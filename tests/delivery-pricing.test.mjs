import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const app = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
const commerce = fs.readFileSync(new URL("../src/services/customer-commerce.mjs", import.meta.url), "utf8");
const partner = fs.readFileSync(new URL("../src/partner-workspaces.js", import.meta.url), "utf8");
const migration = fs.readFileSync(new URL("../supabase/migrations/20261206130000_secure_distance_delivery_and_commission.sql", import.meta.url), "utf8");

function deliveryFee(distanceKm) {
  const chargeableKm = Math.max(1, Math.ceil(distanceKm - 0.000001));
  return 50_000 + (chargeableKm - 1) * 20_000;
}

test("delivery fee follows ₦500 first kilometre and ₦200 per additional kilometre", () => {
  assert.equal(deliveryFee(0.2), 50_000);
  assert.equal(deliveryFee(1), 50_000);
  assert.equal(deliveryFee(1.00000001), 70_000);
  assert.equal(deliveryFee(1.4), 70_000);
  assert.equal(deliveryFee(2), 70_000);
  assert.equal(deliveryFee(2.01), 90_000);
  assert.match(migration, /v_delivery_fee_kobo :=/);
  assert.match(migration, /private\.delivery_quote_for_points/);
});

test("customer addresses must save a precise GPS pin and request a server delivery quote", () => {
  assert.match(app, /enableHighAccuracy: true/);
  assert.match(app, /accuracy > 100/);
  assert.match(commerce, /quote_delivery_for_cart/);
  assert.match(commerce, /location_accuracy_m/);
  assert.match(app, /Delivery quote required/);
});

test("server blocks delivery outside active zones and inaccurate store/customer pins", () => {
  assert.match(migration, /z\.status = 'active'/);
  assert.match(migration, /both pins/);
  assert.match(migration, /p_merchant_accuracy_m > 100/);
  assert.match(migration, /p_customer_accuracy_m > 100/);
});

test("merchant ledger displays the 10 percent commission and net goods proceeds", () => {
  assert.match(migration, /merchant_commission_kobo/);
  assert.match(migration, /subtotal_kobo::numeric \* 10 \/ 100/);
  assert.match(partner, /UNIVERY commission/);
  assert.match(partner, /merchant_net_kobo/);
});
