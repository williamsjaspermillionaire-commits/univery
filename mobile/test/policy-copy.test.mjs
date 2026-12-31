import test from "node:test";
import assert from "node:assert/strict";
import { POLICY_COPY } from "../../src/legal.js";

test("both onboarding policies contain titled sections with readable paragraphs", () => {
  for (const policy of [POLICY_COPY.terms, POLICY_COPY.privacy]) {
    assert.ok(policy.sections.length > 0);
    for (const [heading, paragraphs] of policy.sections) {
      assert.equal(typeof heading, "string");
      assert.ok(Array.isArray(paragraphs) && paragraphs.length > 0);
      assert.ok(paragraphs.every(text => typeof text === "string" && text.trim()));
    }
    assert.ok(policy.launchNote);
  }
});
