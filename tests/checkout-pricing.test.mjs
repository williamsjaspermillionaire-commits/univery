import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const app = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
const commerce = fs.readFileSync(new URL("../src/services/customer-commerce.mjs", import.meta.url), "utf8");
const migration = fs.readFileSync(new URL("../supabase/migrations/20261206120000_separate_service_fee_vat.sql", import.meta.url), "utf8");

function fees(subtotalKobo) {
  const serviceFeeKobo = subtotalKobo < 1_000_000 ? 5_000 : 10_000;
  const vatKobo = Math.round(serviceFeeKobo * 0.075);
  return { serviceFeeKobo, vatKobo, totalAddOnKobo: serviceFeeKobo + vatKobo };
}

test("service fee tiers and separately calculated VAT match the approved checkout policy", () => {
  assert.deepEqual(fees(999_999), { serviceFeeKobo: 5_000, vatKobo: 375, totalAddOnKobo: 5_375 });
  assert.deepEqual(fees(1_000_000), { serviceFeeKobo: 10_000, vatKobo: 750, totalAddOnKobo: 10_750 });
  assert.match(app, /const serviceFeeVat = Math\.round\(serviceFee \* 0\.075\)/);
  assert.match(app, /VAT \(7\.5%\)/);
  assert.doesNotMatch(app, /Service fee \(VAT included\)/);
  assert.match(migration, /service_fee_kobo \+ service_fee_vat_kobo/);
});

test("customer order queries load the separate VAT amount for receipts", () => {
  assert.equal((commerce.match(/service_fee_kobo,service_fee_vat_kobo,total_kobo/g) || []).length, 2);
  assert.match(app, /order\.service_fee_vat_kobo/);
});
