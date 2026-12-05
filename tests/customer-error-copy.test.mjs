import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const auth = await readFile(new URL("../src/auth.js", import.meta.url), "utf8");
const identity = await readFile(new URL("../src/services/identity.js", import.meta.url), "utf8");
const partnerApplications = await readFile(new URL("../src/roles/application-view.mjs", import.meta.url), "utf8");

test("customer and partner screens never instruct users to apply database migrations", () => {
  for (const source of [app, auth, identity, partnerApplications]) {
    assert.doesNotMatch(source, /apply (?:the )?(?:UNIVERY )?(?:identity and onboarding )?migrations|check the database migration|check that all Supabase migrations/i);
  }
});

test("customer app routes caught backend errors through the safe display helper", () => {
  assert.match(app, /function safeCustomerError/);
  assert.doesNotMatch(app, /showToast\(error\.message\)/);
  assert.doesNotMatch(app, /error\?\.message\s*\|\|/);
});

test("partner application feedback does not render raw backend error text", () => {
  assert.match(partnerApplications, /Your request could not be submitted\. Please try again shortly\./);
  assert.doesNotMatch(partnerApplications, /feedback\.textContent = submissionError\?\.message/);
});
