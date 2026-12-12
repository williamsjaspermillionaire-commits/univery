const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { Readable } = require("node:stream");

process.env.PAYSTACK_SECRET_KEY = "sk_test_unit_test_secret";
process.env.PAYSTACK_WEBHOOK_SECRET = "whsec_unit_test_signing_secret";

const {
  verifyWebhookSignature,
  validateSuccessfulCharge,
  readRawBody
} = require("../api/_lib/paystack");

test("accepts valid legacy X-Paystack-Signature", () => {
  const body = Buffer.from('{"event":"charge.success","data":{"amount":50000}}');
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(body).digest("hex");
  assert.equal(verifyWebhookSignature(body, { "x-paystack-signature": signature }), true);
  assert.equal(verifyWebhookSignature(Buffer.from(body.toString() + " "), { "x-paystack-signature": signature }), false);
});

test("accepts current Paystack-Signature and rejects stale timestamps", () => {
  const body = Buffer.from('{"event":"charge.success"}');
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_WEBHOOK_SECRET)
    .update(String(timestamp) + ".").update(body).digest("hex");
  const header = "t=" + timestamp + ",v1=whk_test:" + signature;
  assert.equal(verifyWebhookSignature(body, { "paystack-signature": header }), true);
  assert.equal(verifyWebhookSignature(body, { "paystack-signature": "t=1,v1=whk_test:" + signature }), false);
});

test("accepts only an exact NGN charge matching the stored transaction", () => {
  const transaction = { reference: "UNI-ORDER-123", amount_kobo: 50000, currency: "NGN" };
  const charge = { status: "success", reference: transaction.reference, amount: 50000, currency: "NGN" };

  assert.equal(validateSuccessfulCharge(charge, transaction), true);
  assert.equal(validateSuccessfulCharge({ ...charge, amount: 49999 }, transaction), false);
  assert.equal(validateSuccessfulCharge({ ...charge, currency: "USD" }, transaction), false);
  assert.equal(validateSuccessfulCharge(charge, { ...transaction, currency: "USD" }), false);
  assert.equal(validateSuccessfulCharge({ ...charge, amount: 50000.5 }, transaction), false);
  assert.equal(validateSuccessfulCharge({ ...charge, amount: 0 }, transaction), false);
  assert.equal(validateSuccessfulCharge({ ...charge, reference: "UNI-OTHER-456" }, transaction), false);
  assert.equal(validateSuccessfulCharge({ ...charge, status: "failed" }, transaction), false);
});

test("rejects oversized webhook payloads", async () => {
  const req = Readable.from([Buffer.from("12345")]);
  await assert.rejects(readRawBody(req, 4), /too large/i);
});
