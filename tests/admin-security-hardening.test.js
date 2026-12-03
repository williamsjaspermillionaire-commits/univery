import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const admin = await readFile(new URL("../src/admin-access.js", import.meta.url), "utf8");
const partner = await readFile(new URL("../src/partner-workspaces.js", import.meta.url), "utf8");
const staff = await readFile(new URL("../supabase/migrations/20261129120019_secure_staff_permission_mutations.sql", import.meta.url), "utf8");
const merchantProfile = await readFile(new URL("../supabase/migrations/20261129120020_secure_merchant_store_profile_updates.sql", import.meta.url), "utf8");
const inventory = await readFile(new URL("../supabase/migrations/20261129120021_secure_merchant_inventory_adjustments.sql", import.meta.url), "utf8");
const productAvailability = await readFile(new URL("../supabase/migrations/20261129120022_secure_merchant_product_availability.sql", import.meta.url), "utf8");
const grantByEmail = await readFile(new URL("../supabase/migrations/20261129120024_admin_staff_grant_by_email.sql", import.meta.url), "utf8");
const verifiedStaffGrant = await readFile(new URL("../supabase/migrations/20261129120025_require_verified_active_staff_accounts.sql", import.meta.url), "utf8");
const noStaffScope = await readFile(new URL("../supabase/migrations/20261129120026_remove_staff_directory_grant_option.sql", import.meta.url), "utf8");
const ownerStaffRead = await readFile(new URL("../supabase/migrations/20261129120027_restore_owner_staff_permission_read.sql", import.meta.url), "utf8");
const verifiedRecipientRpc = await readFile(new URL("../supabase/migrations/20261129120028_enforce_verified_staff_recipients_in_grant_rpc.sql", import.meta.url), "utf8");

test("staff grants and revocations are owner-only transactional RPCs and audited", () => {
  assert.match(staff, /drop policy admin_staff_permissions_owner/i);
  assert.match(staff, /create or replace function public\.admin_set_staff_permission/i);
  assert.match(staff, /private\.is_univery_owner\(\)/i);
  assert.match(staff, /insert into public\.audit_logs/i);
  assert.match(staff, /create or replace function public\.admin_revoke_staff/i);
  assert.match(grantByEmail, /auth\.users u join public\.profiles p/i);
  assert.match(grantByEmail, /admin_set_staff_permission\(v_user_id,p_permission\)/i);
  assert.match(verifiedStaffGrant, /u\.email_confirmed_at is not null/i);
  assert.match(verifiedStaffGrant, /v_suspended is not null/i);
  assert.doesNotMatch(noStaffScope, /p_permission not in \([^)]*staff[^)]*\)/i);
  assert.doesNotMatch(admin, /"audit","staff","settings"/);
  assert.match(ownerStaffRead, /create policy admin_staff_permissions_owner_read/i);
  assert.match(ownerStaffRead, /private\.is_univery_owner\(\)/i);
  assert.match(verifiedRecipientRpc, /u\.email_confirmed_at is not null and p\.suspended_at is null/i);
  assert.match(admin, /name="email" type="email"/);
  assert.match(admin, /rpc\("admin_grant_staff_by_email"/);
  assert.match(admin, /rpc\("admin_grant_staff_by_email"/);
  assert.match(admin, /rpc\("admin_revoke_staff"/);
  assert.doesNotMatch(admin, /from\("user_roles"\)\.upsert\(/);
  assert.doesNotMatch(admin, /from\("admin_staff_permissions"\)\.delete\(/);
});

test("merchant profile changes use a validated owner RPC instead of direct updates", () => {
  assert.match(merchantProfile, /drop policy merchant_businesses_owner_update/i);
  assert.match(merchantProfile, /merchant_update_store_profile/i);
  assert.match(merchantProfile, /private\.has_approved_role\('merchant'/i);
  assert.match(merchantProfile, /p_delivery_fee_kobo<0/i);
  assert.match(merchantProfile, /insert into public\.audit_logs/i);
  assert.match(partner, /rpc\("merchant_update_store_profile_extended"/);
  assert.doesNotMatch(partner, /from\("merchant_businesses"\)\.update\(/);
});

test("merchant stock and availability writes preserve inventory reservations", () => {
  assert.match(inventory, /drop policy product_inventory_owner_update/i);
  assert.match(inventory, /p_on_hand<v_reserved/i);
  assert.match(inventory, /update public\.product_inventory set on_hand=p_on_hand/i);
  assert.match(inventory, /reserved units/i);
  assert.match(productAvailability, /drop policy products_owner_update/i);
  assert.match(productAvailability, /v_on_hand<=v_reserved/i);
  assert.match(partner, /rpc\("merchant_set_product_stock"/);
  assert.match(partner, /rpc\("merchant_set_product_availability"/);
  assert.doesNotMatch(partner, /from\("product_inventory"\)\.update\(/);
  assert.doesNotMatch(partner, /from\("products"\)\.update\(/);
});

test("merchant product creation relies on the inventory initialization trigger", () => {
  assert.match(partner, /from\("products"\)\.insert\(/);
  assert.doesNotMatch(partner, /from\("product_inventory"\)\.insert\(/);
  assert.match(partner, /if\(raw===null\)return/);
  assert.match(partner, /value="grocery"/);
  assert.match(partner, /business_type==="grocery"/);
});

test("merchant admin reviews record optional reviewer notes", () => {
  assert.match(admin, /p_reviewer_note:note\.trim\(\)\|\|null/);
  assert.match(admin, /review_merchant_business/);
});

test("role application review shows submitted details and stores reviewer notes", () => {
  assert.match(admin, /application_details/);
  assert.match(admin, /jsonDetails\(x\.application_details\)/);
  assert.match(admin, /p_reviewer_note:note\.trim\(\)\|\|null/);
});

test("revoked admin rows do not offer a repeated revoke action", () => {
  assert.match(admin, /role\.status!=="approved"\?"Revoked"/);
});

test("support assignment handles stale records safely", () => {
  assert.match(admin, /Support ticket not found\. Refresh and try again/);
  assert.match(admin, /\?\.value\|\|null/);
});

test("admin navigation exposes settings and overview customer count is role-based", () => {
  assert.match(admin, /settings:\["Settings","settings"\]/);
  assert.match(admin, /\["user_roles","Customers",\["role","customer"\],\["status","approved"\]\]/);
  assert.match(admin, /if\(roleFilter\)query=query\.eq\(roleFilter\[0\],roleFilter\[1\]\)/);
});
