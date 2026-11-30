const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const migrations = path.join(root, "supabase", "migrations");
const productCreate = fs.readFileSync(path.join(migrations, "20261130061000_merchant_product_create_grant.sql"), "utf8");
const productUpdate = fs.readFileSync(path.join(migrations, "20261130061500_secure_merchant_product_updates.sql"), "utf8");
const latePayment = fs.readFileSync(path.join(migrations, "20261130062000_reconcile_late_paystack_success_after_cancel.sql"), "utf8");
const partnerUi = fs.readFileSync(path.join(root, "src", "partner-workspaces.js"), "utf8");

test("merchant product creation remains constrained by owner RLS and least-privilege grants", () => {
  assert.match(productCreate, /grant insert on public\.products to authenticated/i);
  assert.match(productCreate, /revoke insert on public\.products from anon/i);
  const base = fs.readFileSync(path.join(migrations, "20261128140247_merchant_catalog_carts_orders.sql"), "utf8");
  assert.match(base, /create policy products_owner_create on public\.products\s+for insert to authenticated[\s\S]*?with check/i);
  assert.match(base, /b\.owner_id = \(select auth\.uid\(\)\)/i);
  assert.match(base, /b\.status = 'approved'/i);
});

test("merchant product editing RPC validates approved owner, values, and privileges", () => {
  assert.match(productUpdate, /security definer/i);
  assert.match(productUpdate, /set search_path = ''/i);
  assert.match(productUpdate, /private\.is_current_user_active\(\)/i);
  assert.match(productUpdate, /private\.has_approved_role\('merchant'::public\.univery_role\)/i);
  assert.match(productUpdate, /b\.owner_id = v_user_id and b\.status = 'approved'/i);
  assert.match(productUpdate, /length\(v_name\) < 2 or length\(v_name\) > 160/i);
  assert.match(productUpdate, /p_price_kobo < 1 or p_price_kobo > 1000000000000/i);
  assert.match(productUpdate, /revoke all on function public\.merchant_update_product\(uuid,text,text,bigint\) from public, anon/i);
  assert.match(productUpdate, /grant execute on function public\.merchant_update_product\(uuid,text,text,bigint\) to authenticated/i);
  assert.match(partnerUi, /Partner\.editProduct/);
  assert.match(partnerUi, /Partner\.updateProduct/);
  assert.match(partnerUi, /rpc\("merchant_update_product"/);
});

test("verified late payment after cancellation is recorded and queued for refund review", () => {
  assert.match(latePayment, /v_order\.status = 'cancelled' and v_order\.payment_status = 'pending'/i);
  assert.match(latePayment, /set payment_status = 'paid'/i);
  assert.match(latePayment, /set status = 'success', paid_at = v_now/i);
  assert.match(latePayment, /insert into public\.refund_requests/i);
  assert.match(latePayment, /'requested'/i);
  assert.match(latePayment, /not exists\s*\(select 1 from public\.refund_requests/i);
  assert.match(latePayment, /v_tx\.status = 'success' and v_order\.payment_status = 'paid'/i);
  assert.match(latePayment, /revoke all on function public\.finalize_paystack_payment\(text\) from public, anon, authenticated/i);
  assert.match(latePayment, /grant execute on function public\.finalize_paystack_payment\(text\) to service_role/i);
});


test("merchant inventory UI protects reserved stock and uses secure stock RPCs", () => {
  assert.match(partnerUi, /availableNow=Math\.max\(0,Number\(current\.on_hand\|\|0\)-Number\(current\.reserved\|\|0\)\)/);
  assert.match(partnerUi, /p_on_hand:on_hand/);
  assert.match(partnerUi, /merchant_set_product_stock/);
  assert.match(partnerUi, /reserved\|\|0/);
  assert.match(partnerUi, /merchant_set_product_availability/);
  assert.match(partnerUi, /stock\+' available/);
});


test("merchant sold-out action safely sets on-hand to reserved inventory", () => {
  assert.match(partnerUi, /async function setSoldOut\(id\)/);
  assert.match(partnerUi, /p_on_hand:reserved/);
  assert.match(partnerUi, /Reserved orders remain protected/);
  assert.match(partnerUi, /setSoldOut,toggleOnline/);
});
