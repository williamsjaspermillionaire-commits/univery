import test from "node:test";
import assert from "node:assert/strict";
import {
  activeModeStorageKey,
  getSwitchableModes,
  hasAdministratorAccess,
  isModeApproved,
  readActiveMode,
  resolveActiveMode,
  resolveIdentityMode,
  roleForMode,
  writeActiveMode
} from "../src/roles/access.mjs";
import {
  applicationStatusLabel,
  assertSpecializedApplicationBackend,
  RoleApplicationError,
  submitBasicRoleApplication,
  validateBasicApplication
} from "../src/services/roles/applications.mjs";

function mockStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
    values
  };
}

test("ordinary switcher exposes only approved customer and partner roles, never admin", () => {
  assert.deepEqual(
    getSwitchableModes(["customer", "merchant", "admin", "not-a-role"]),
    ["customer", "merchant"]
  );
  assert.equal(hasAdministratorAccess(["admin"]), true);
  assert.equal(isModeApproved("admin", ["admin"]), false);
  assert.equal(roleForMode("ambassador"), "influencer");
});

test("active mode restore is user-scoped and stale/unapproved modes fall back safely", () => {
  const storage = mockStorage();
  assert.equal(activeModeStorageKey("user-1"), "univery.active-mode.v1.user-1");
  writeActiveMode(storage, "user-1", "merchant", ["customer", "merchant"]);
  assert.equal(readActiveMode(storage, "user-1"), "merchant");
  assert.equal(readActiveMode(storage, "user-2"), null);
  assert.equal(resolveIdentityMode({ user: { id: "user-1" }, roles: ["customer"] }, storage), "customer");
  assert.equal(resolveActiveMode(["rider"], { requestedMode: "admin", storedMode: "merchant" }), "rider");
});

test("mode changes reject roles absent from database-approved roles", () => {
  const storage = mockStorage();
  assert.throws(
    () => writeActiveMode(storage, "user-1", "merchant", ["customer"]),
    (error) => error.code === "ROLE_NOT_APPROVED"
  );
});

test("basic role request validates completed onboarding and campus context", () => {
  assert.equal(Object.keys(validateBasicApplication({
    role: "rider",
    identity: {
      user: { id: "user-1" },
      onboarding: { completed: true },
      profile: { university_id: "uni-1", campus_id: "campus-1" }
    }
  })).length, 0);
  assert.ok(validateBasicApplication({ role: "admin", identity: {} }).role);
});

test("basic role request relies on RLS for user ownership and stores only supported fields", async () => {
  let inserted;
  const supabase = {
    from(table) {
      assert.equal(table, "role_applications");
      return {
        insert(value) {
          inserted = value;
          return {
            select(columns) {
              assert.equal(columns, "id,role,status,created_at");
              return { single: async () => ({ data: { id: "application-1", role: value.role, status: "pending" }, error: null }) };
            }
          };
        }
      };
    }
  };
  const result = await submitBasicRoleApplication(supabase, {
    role: "merchant",
    identity: {
      user: { id: "user-1" },
      onboarding: { completed: true },
      profile: { university_id: "uni-1", campus_id: "campus-1" }
    },
    applicantNote: "Campus food vendor"
  });
  assert.equal(result.id, "application-1");
  assert.deepEqual(inserted, {
    role: "merchant",
    university_id: "uni-1",
    campus_id: "campus-1",
    applicant_note: "Campus food vendor"
  });
  assert.equal(Object.hasOwn(inserted, "user_id"), false);
});

test("generic role applications fail closed for rider details without the secure rider flow", () => {
  assert.throws(
    () => assertSpecializedApplicationBackend("rider"),
    (error) => error instanceof RoleApplicationError && error.code === "ROLE_APPLICATION_SCHEMA_REQUIRED"
  );
  assert.equal(applicationStatusLabel("pending"), "Under review");
  assert.equal(applicationStatusLabel("additional_information_requested"), "Unknown status");
});
