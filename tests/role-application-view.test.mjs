import test from "node:test";
import assert from "node:assert/strict";
import {
  bindRoleApplicationForm,
  renderRoleApplicationView
} from "../src/roles/application-view.mjs";

const identity = {
  user: { id: "user-1" },
  profile: { university_id: "uni-1", campus_id: "campus-1" },
  roles: ["customer"],
  onboarding: { completed: true }
};

test("role application view only renders supported basic fields and explains missing intake", () => {
  const html = renderRoleApplicationView({ role: "rider", identity });

  assert.match(html, /Rider application/);
  assert.match(html, /Submit basic role request/);
  assert.match(html, /identity documents and private rider records are not collected here yet/i);
  assert.match(html, /name="applicantNote"/);
  assert.doesNotMatch(html, /type="file"/);
  assert.doesNotMatch(html, /governmentIdPath|bank details field/i);
});

test("role request is blocked until the profile has completed onboarding and selected a campus", () => {
  const html = renderRoleApplicationView({
    role: "merchant",
    identity: { user: { id: "user-1" }, profile: {}, onboarding: { completed: false } }
  });

  assert.match(html, /Complete customer onboarding/);
  assert.match(html, /<button[^>]+disabled/);
});

test("pending and approved roles cannot submit a second basic request", () => {
  const pending = renderRoleApplicationView({
    role: "rider",
    identity,
    applications: [{ role: "rider", status: "pending", created_at: "2026-11-28T12:00:00Z" }]
  });
  const approved = renderRoleApplicationView({
    role: "merchant",
    identity: { ...identity, roles: ["customer", "merchant"] }
  });

  assert.match(pending, /under review/i);
  assert.match(pending, /<button[^>]+disabled/);
  assert.match(approved, /already approved/);
  assert.match(approved, /<button[^>]+disabled/);
});

test("untrusted status text and error messages are escaped", () => {
  const html = renderRoleApplicationView({
    role: "influencer",
    identity,
    error: "<script>alert(1)</script>",
    applications: [{ role: "influencer", status: "<img src=x>", created_at: "2026-11-28T12:00:00Z" }]
  });

  assert.doesNotMatch(html, /<script>|<img/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Unknown status/);
});

test("form submits only through the Phase A service and keeps database success visible", async () => {
  let submitHandler;
  let payload;
  const feedback = { textContent: "", setAttribute(name, value) { this[name] = value; } };
  const button = { disabled: false };
  const form = {
    dataset: {},
    matches: (selector) => selector === "[data-role-application-form]",
    querySelector: () => button,
    elements: { namedItem: () => ({ value: "Student-run food stall" }) }
  };
  const root = {
    addEventListener(type, handler) { assert.equal(type, "submit"); submitHandler = handler; },
    removeEventListener() {},
    querySelector: () => feedback
  };
  const supabase = {
    from(table) {
      assert.equal(table, "role_applications");
      return {
        insert(value) {
          payload = value;
          return { select: () => ({ single: async () => ({ data: { id: "req-1", role: "merchant", status: "pending" }, error: null }) }) };
        }
      };
    }
  };
  const unsubscribe = bindRoleApplicationForm(root, { supabase, identity, role: "merchant" });
  let prevented = false;
  const result = await submitHandler({ target: form, preventDefault() { prevented = true; } });

  assert.equal(prevented, true);
  assert.equal(result.id, "req-1");
  assert.deepEqual(payload, {
    role: "merchant",
    university_id: "uni-1",
    campus_id: "campus-1",
    applicant_note: "Student-run food stall"
  });
  assert.equal(Object.hasOwn(payload, "user_id"), false);
  assert.equal(feedback.textContent, "Request req-1 was submitted for review.");
  assert.equal(button.disabled, true);
  assert.equal(form.dataset.submitting, "false");
  unsubscribe();
});
