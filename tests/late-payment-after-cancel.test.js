const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migration = fs.readFileSync(
  path.join(__dirname, "../supabase/migrations/20261210180000_late_payment_after_cancel_transition_fix.sql"),
  "utf8"
);
const paymentMigration = fs.readFileSync(
  path.join(__dirname, "../supabase/migrations/20261130062000_reconcile_late_paystack_success_after_cancel.sql"),
  "utf8"
);

test("verified late payment is allowed to be recorded on an already-cancelled order", () => {
  assert.match(migration, /old\.payment_status = 'pending' and new\.payment_status = 'paid' and old\.status = 'cancelled' and new\.status = 'cancelled'/);
});

test("late successful payment creates an automatic refund review request", () => {
  assert.match(paymentMigration, /Verified Paystack payment completed after order cancellation\. Refund review required\./);
  assert.match(paymentMigration, /insert into public\.refund_requests/);
});

test("payment transition guard remains private", () => {
  assert.match(migration, /revoke all on function private\.guard_order_transition\(\) from public, anon, authenticated/);
});
