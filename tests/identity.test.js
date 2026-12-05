import test from "node:test";
import assert from "node:assert/strict";
import {
  applyForRole,
  getIdentity,
  isMissingMerchantIdentitySchema,
  isMissingRiderApplicationSchema,
  normalizeNigerianPhone,
  safeRedirectTarget,
  saveOnboardingProgress
} from "../src/services/identity.js";

test("Nigerian mobile phone numbers normalize to E.164", () => {
  assert.equal(normalizeNigerianPhone("0801 234 5678"), "+2348012345678");
  assert.equal(normalizeNigerianPhone("801-234-5678"), "+2348012345678");
  assert.equal(normalizeNigerianPhone("+234 (801) 234 5678"), "+2348012345678");
  assert.equal(normalizeNigerianPhone("2348012345678"), "+2348012345678");
  assert.equal(normalizeNigerianPhone("+14155550123"), "");
  assert.equal(normalizeNigerianPhone("0801 234 567"), "");
});

test("safe redirect accepts only same-origin absolute paths", () => {
  assert.equal(safeRedirectTarget("/orders?filter=open#latest", "https://univery.example"), "/orders?filter=open#latest");
  assert.equal(safeRedirectTarget("//attacker.example/path", "https://univery.example"), "");
  assert.equal(safeRedirectTarget("https://attacker.example/path", "https://univery.example"), "");
  assert.equal(safeRedirectTarget("/\\attacker.example", "https://univery.example"), "");
  assert.equal(safeRedirectTarget("javascript:alert(1)", "https://univery.example"), "");
});

function query(result) {
  const builder = {
    select() { return builder; },
    eq() { return builder; },
    order() { return Promise.resolve(result); },
    maybeSingle() { return Promise.resolve(result); },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); }
  };
  return builder;
}

test("identity includes the server-side suspension marker", async () => {
  const profile = {
    id: "user-1", full_name: "Member", phone: null, university_id: null, campus_id: null,
    avatar_path: null, suspended_at: "2026-11-28T12:00:00Z", onboarding_step: 1,
    onboarding_preferences: [], onboarding_completed_at: null, terms_version: null, privacy_version: null
  };
  const supabase = {
    from(table) {
      if (table === "profiles") return query({ data: profile, error: null });
      if (table === "user_roles") return query({ data: [{ role: "customer", status: "approved" }], error: null });
      if (table === "role_applications") return query({ data: [], error: null });
      throw new Error("Unexpected table " + table);
    }
  };
  const identity = await getIdentity(supabase, { id: "user-1" });
  assert.equal(identity.suspendedAt, profile.suspended_at);
  assert.deepEqual(identity.roles, ["customer"]);
  assert.equal(identity.identityVerificationAvailable, true);
  assert.equal(identity.riderApplicationAvailable, true);
});

test("missing merchant identity migration does not disable rider applications", async () => {
  const profile = {
    id: "user-1", full_name: "Member", phone: null, university_id: null, campus_id: null,
    avatar_path: null, suspended_at: null, onboarding_step: 1, onboarding_preferences: [],
    onboarding_completed_at: null, terms_version: null, privacy_version: null
  };
  let applicationQueries = 0;
  const missingColumn = {
    code: "42703",
    message: "column role_applications.identity_document_path does not exist"
  };
  const supabase = {
    from(table) {
      if (table === "profiles") return query({ data: profile, error: null });
      if (table === "user_roles") return query({ data: [{ role: "customer", status: "approved" }], error: null });
      if (table === "role_applications") {
        applicationQueries++;
        if (applicationQueries === 1) return query({ data: [{ id: "application-1", role: "rider", status: "pending", created_at: "2026-12-03" }], error: null });
        if (applicationQueries === 2) return query({ data: null, error: missingColumn });
        return query({ data: [{ id: "application-1", rider_identity_document_path: "private/id.png" }], error: null });
      }
      throw new Error("Unexpected table " + table);
    }
  };

  const identity = await getIdentity(supabase, { id: "user-1" });

  assert.equal(identity.identityVerificationAvailable, false);
  assert.equal(identity.riderApplicationAvailable, true);
  assert.equal(applicationQueries, 3);
  assert.equal(identity.applications[0].role, "rider");
  assert.equal(identity.applications[0].rider_identity_document_path, "private/id.png");
  assert.equal(isMissingMerchantIdentitySchema(missingColumn), true);
  assert.equal(isMissingMerchantIdentitySchema({ code: "42703", message: "column profiles.phone does not exist" }), false);
});

test("missing rider verification migration does not disable merchant applications", async () => {
  const profile = {
    id: "user-1", full_name: "Member", phone: null, university_id: null, campus_id: null,
    avatar_path: null, suspended_at: null, onboarding_step: 1, onboarding_preferences: [],
    onboarding_completed_at: null, terms_version: null, privacy_version: null
  };
  let applicationQueries = 0;
  const missingRiderColumn = {
    code: "42703",
    message: "column role_applications.rider_identity_document_path does not exist"
  };
  const supabase = {
    from(table) {
      if (table === "profiles") return query({ data: profile, error: null });
      if (table === "user_roles") return query({ data: [{ role: "customer", status: "approved" }], error: null });
      if (table === "role_applications") {
        applicationQueries++;
        if (applicationQueries === 1) return query({ data: [{ id: "application-1", role: "merchant", status: "pending", created_at: "2026-12-03" }], error: null });
        if (applicationQueries === 2) return query({ data: [{ id: "application-1", identity_document_path: "private/id.png" }], error: null });
        return query({ data: null, error: missingRiderColumn });
      }
      throw new Error("Unexpected table " + table);
    }
  };

  const identity = await getIdentity(supabase, { id: "user-1" });

  assert.equal(identity.identityVerificationAvailable, true);
  assert.equal(identity.riderApplicationAvailable, false);
  assert.equal(identity.applications[0].identity_document_path, "private/id.png");
  assert.equal(isMissingRiderApplicationSchema(missingRiderColumn), true);
});

test("onboarding saves a normalized phone only for the authenticated user's profile", async () => {
  const calls = [];
  const profileQuery = {
    update(values) { calls.push(["update", values]); return profileQuery; },
    eq(column, value) { calls.push(["eq", column, value]); return Promise.resolve({ error: null }); }
  };
  const supabase = {
    auth: { async getUser() { return { data: { user: { id: "authenticated-user" } }, error: null }; } },
    from(table) { calls.push(["from", table]); return profileQuery; },
    async rpc(name, values) { calls.push(["rpc", name, values]); return { error: null }; }
  };

  await saveOnboardingProgress(supabase, {
    step: 1, fullName: "Member", phone: "0801 234 5678", campusId: "campus-1", preferences: [], acceptPolicies: false
  });

  assert.deepEqual(calls[0], ["from", "profiles"]);
  assert.deepEqual(calls[1], ["update", { phone: "+2348012345678" }]);
  assert.deepEqual(calls[2], ["eq", "id", "authenticated-user"]);
  assert.equal(calls[3][0], "rpc");
  assert.equal(calls[3][1], "save_onboarding_progress");
});

test("onboarding rejects an invalid phone before making network calls", async () => {
  let called = false;
  const supabase = {
    auth: { async getUser() { called = true; return { data: { user: { id: "user-1" } }, error: null }; } },
    from() { called = true; throw new Error("unexpected profile access"); },
    async rpc() { called = true; return { error: null }; }
  };
  await assert.rejects(
    saveOnboardingProgress(supabase, { step: 1, fullName: "Member", phone: "bad", campusId: "campus-1", preferences: [], acceptPolicies: false }),
    /valid Nigerian mobile number/
  );
  assert.equal(called, false);
});


test("partner role applications use the permission-checked submit RPC", async () => {
  const calls = [];
  const supabase = {
    async rpc(name, parameters) {
      calls.push({ name, parameters });
      return { error: null };
    },
    from() { throw new Error("Role applications must not insert directly from the browser."); }
  };
  const identity = { profile: { university_id: "university-1", campus_id: "campus-1" } };
  const details = {
    business_name: "Choba Kitchen",
    location_confirmed: "yes",
    latitude: "4.9",
    longitude: "6.9",
    location_accuracy: "12"
  };
  await applyForRole(supabase, "merchant", identity, details);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, "submit_role_application");
  assert.deepEqual(calls[0].parameters, {
    p_role: "merchant",
    p_application_details: details,
    p_applicant_note: "Store: Choba Kitchen"
  });
});

test("partner role application rejects incomplete campus identity before calling backend", async () => {
  let called = false;
  const supabase = { async rpc() { called = true; return { error: null }; } };
  await assert.rejects(
    applyForRole(supabase, "rider", { profile: { university_id: null, campus_id: "campus-1" } }, {}),
    /Complete your university and campus profile/
  );
  assert.equal(called, false);
});

test("customer role cannot be requested as a partner application", async () => {
  let called = false;
  const supabase = { async rpc() { called = true; return { error: null }; } };
  await assert.rejects(
    applyForRole(supabase, "customer", { profile: { university_id: "u", campus_id: "c" } }, {}),
    /role cannot be requested/
  );
  assert.equal(called, false);
});
