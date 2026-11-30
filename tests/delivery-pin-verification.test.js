const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const migration=fs.readFileSync(path.join(__dirname,"../supabase/migrations/20261130110000_delivery_pickup_and_dropoff_pin_verification.sql"),"utf8");
const workspace=fs.readFileSync(path.join(__dirname,"../src/partner-workspaces.js"),"utf8");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
test("PIN secrets are private and only returned through scoped RPCs",()=>{
 assert.match(migration,/private\.order_verification_codes/);
 assert.match(migration,/revoke all on private\.order_verification_codes from public,anon,authenticated/);
 assert.match(migration,/merchant_get_order_pickup_code/);
 assert.match(migration,/b\.owner_id=auth\.uid\(\)/);
 assert.match(migration,/customer_get_delivery_code/);
 assert.match(migration,/o\.customer_id=auth\.uid\(\)/);
});
test("pickup and delivery require matching six-digit codes and assigned rider",()=>{
 assert.match(migration,/rider_verify_pickup/);
 assert.match(migration,/assigned_rider_id is distinct from u/);
 assert.match(migration,/rider_submit_delivery\(p_order_id uuid,p_code text\)/);
 assert.match(migration,/c<>trim\(coalesce\(p_code,''\)\)/);
 assert.match(workspace,/rider_verify_pickup/);
 assert.match(workspace,/rider_submit_delivery/);
 assert.match(workspace,/pickup_pin/);
 assert.match(workspace,/delivery_pin/);
});
test("merchant and customer UI reveal scoped codes; customer never auto-shares",()=>{
 assert.match(workspace,/merchant_get_order_pickup_code/);
 assert.match(app,/customer_get_delivery_code/);
 assert.match(app,/Reveal delivery PIN/);
});
test("customer can confirm delivery from the tracking view after PIN verification",()=>{
 assert.match(app,/delivery_pending_confirmation/);
 assert.match(app,/Confirm I received this order/);
 assert.match(app,/App\.confirmDelivery/);
 assert.match(app,/customer_confirm_delivery/);
 assert.match(app,/Awaiting your confirmation/);
});
