const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migration = fs.readFileSync(
  path.join(__dirname, "../supabase/migrations/20261210173000_delivery_confirmation_transition_fix.sql"),
  "utf8"
);
const pinMigration = fs.readFileSync(
  path.join(__dirname, "../supabase/migrations/20261130110000_delivery_pickup_and_dropoff_pin_verification.sql"),
  "utf8"
);
const app = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");

test("order and event constraints include the two-step delivery confirmation state", () => {
  assert.match(migration, /delivery_pending_confirmation/);
  assert.match(migration, /orders_status_check/);
  assert.match(migration, /order_events_from_status_check/);
  assert.match(migration, /order_events_to_status_check/);
});

test("rider PIN verification can enter customer confirmation only after paid delivery", () => {
  assert.match(migration, /old\.status in \('picked_up', 'in_transit', 'arriving'\) and new\.status = 'delivery_pending_confirmation' and new\.payment_status = 'paid'/);
  assert.match(pinMigration, /update public\.orders set status='delivery_pending_confirmation'/);
});

test("customer receipt confirmation can advance the pending state to delivered", () => {
  assert.match(migration, /old\.status = 'delivery_pending_confirmation' and new\.status = 'delivered' and new\.payment_status = 'paid'/);
  assert.match(app, /customer_confirm_delivery/);
});

test("delivery state guard remains private", () => {
  assert.match(migration, /revoke all on function private\.guard_order_transition\(\) from public, anon, authenticated/);
});
