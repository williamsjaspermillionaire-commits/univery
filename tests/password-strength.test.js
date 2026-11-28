import test from "node:test";
import assert from "node:assert/strict";
import { measurePasswordStrength } from "../src/password-strength.mjs";

test("password strength accepts long varied non-personal passwords", () => {
  const result = measurePasswordStrength("Mango!Lake9QbRiver");
  assert.equal(result.acceptable, true);
  assert.equal(result.score, 6);
  assert.equal(result.label, "Very strong");
});

test("password strength rejects short, common, sequential, and repeated patterns", () => {
  for (const value of ["Pass1!", "Univery123!", "Abcd1234!xyz", "AAAA!1234abc"]) {
    assert.equal(measurePasswordStrength(value).acceptable, false, value);
  }
});

test("password strength rejects personal name and email fragments", () => {
  const result = measurePasswordStrength("Williams!Campus9", {
    name: "Williams Jasper",
    email: "williams@example.com"
  });
  assert.equal(result.acceptable, false);
  assert.equal(result.issues.personal, true);
});

test("empty password reports all unmet requirements", () => {
  const result = measurePasswordStrength("");
  assert.equal(result.acceptable, false);
  assert.equal(result.score, 0);
  assert.equal(result.requirements.every((rule) => !rule.met), true);
});
