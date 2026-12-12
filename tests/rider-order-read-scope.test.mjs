import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const migration = fs.readFileSync(
  new URL("../supabase/migrations/20261212090000_rider_order_read_scope_to_assigned_only.sql", import.meta.url),
  "utf8"
);
const workspace = fs.readFileSync(new URL("../src/partner-workspaces.js", import.meta.url), "utf8");

test("direct rider order reads are limited to the rider already assigned to the order", () => {
  assert.match(migration, /drop policy if exists orders_rider_read on public\.orders/i);
  assert.match(migration, /assigned_rider_id\s*=\s*\(select auth\.uid\(\)\)/i);
  assert.match(migration, /private\.has_approved_role\('rider'::public\.univery_role\)/i);
  assert.match(migration, /private\.is_current_user_active\(\)/i);
  assert.match(migration, /rp\.status\s*=\s*'approved'/i);
  assert.doesNotMatch(migration, /status\s*=\s*'ready_for_pickup'\s+and\s+assigned_rider_id\s+is\s+null/i);
});

test("direct rider order-item reads require an assigned order and approved campus profile", () => {
  assert.match(migration, /drop policy if exists order_items_rider_read on public\.order_items/i);
  assert.match(migration, /o\.assigned_rider_id\s*=\s*\(select auth\.uid\(\)\)/i);
  assert.match(migration, /rp\.campus_id\s*=\s*o\.campus_id/i);
  assert.match(migration, /rp\.status\s*=\s*'approved'/i);
});

test("unassigned offers continue through the recipient-scoped dispatch RPC", () => {
  assert.match(workspace, /client\.rpc\("rider_get_dispatch_offers"\)/);
  assert.match(workspace, /supabase\(\)\.rpc\("rider_respond_dispatch_offer"/);
  assert.match(workspace, /client\.from\("orders"\)\.select\("\*,order_items\(\*\),merchant_businesses\(name,public_address\)"\)\.eq\("assigned_rider_id",user\)/);
});
