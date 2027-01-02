import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const source = fs.readFileSync(new URL("../api/_lib/paystack.js", import.meta.url), "utf8");

function validKey(value) {
  return /^sk_(?:test|live)_[A-Za-z0-9]+$/.test(String(value || ""));
}

test("Paystack server configuration accepts valid test and live secret key prefixes", () => {
  assert.equal(validKey("sk_test_123abc"), true);
  assert.equal(validKey("sk_live_123abc"), true);
  assert.equal(validKey("pk_live_123abc"), false);
  assert.equal(validKey(""), false);
  assert.match(source, /sk_\(\?:test\|live\)/);
  assert.match(source, /isValidPaystackSecret\(\)/);
});

test("Paystack initialization, verification and webhook use server-side verification", () => {
  const initialize = fs.readFileSync(new URL("../api/paystack/initialize.js", import.meta.url), "utf8");
  const verify = fs.readFileSync(new URL("../api/paystack/verify.js", import.meta.url), "utf8");
  const webhook = fs.readFileSync(new URL("../api/paystack/webhook.js", import.meta.url), "utf8");
  assert.match(initialize, /order\.total_kobo/);
  assert.match(verify, /createRecovery\(payment\)/);
  assert.match(fs.readFileSync(new URL("../api/_lib/payment-recovery.js", import.meta.url), "utf8"), /validateSuccessfulCharge\(charge,transaction\)/);
  assert.match(webhook, /verifyWebhookSignature/);
  assert.match(webhook, /verifyWithPaystack/);
  assert.match(webhook, /callFinalize/);
});
