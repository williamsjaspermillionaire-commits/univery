import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  MERCHANT_OPERATING_DAYS,
  buildMerchantOperatingHours,
  isValidMerchantOperatingHours
} from "../src/services/merchant-onboarding.mjs";

const openHours = Object.fromEntries(MERCHANT_OPERATING_DAYS.map(({ key }, index) => [
  key,
  index < 5
    ? { closed: false, open: "09:00", close: "18:00" }
    : { closed: true, open: null, close: null }
]));

test("merchant hours require a complete week, valid ranges, and at least one open day", () => {
  assert.equal(isValidMerchantOperatingHours(openHours), true);
  assert.equal(isValidMerchantOperatingHours({ ...openHours, monday: { closed: false, open: "18:00", close: "09:00" } }), false);
  assert.equal(isValidMerchantOperatingHours({ ...openHours, monday: { closed: true, open: "09:00", close: null } }), false);
  assert.equal(isValidMerchantOperatingHours(Object.fromEntries(MERCHANT_OPERATING_DAYS.map(({ key }) => [
    key,
    { closed: true, open: null, close: null }
  ]))), false);
  assert.equal(isValidMerchantOperatingHours({ ...openHours, extra: { closed: true, open: null, close: null } }), false);
});

test("merchant form hours serialize closed days as null and reject malformed submissions", () => {
  const values = new Map([
    ["hours_monday_open", "09:00"],
    ["hours_monday_close", "18:00"],
    ["hours_monday_closed", null],
    ...MERCHANT_OPERATING_DAYS.filter(({ key }) => key !== "monday").map(({ key }) => [
      `hours_${key}_closed`, "yes"
    ])
  ]);
  const hours = buildMerchantOperatingHours({ get: (name) => values.get(name) ?? null });
  assert.deepEqual(hours.monday, { closed: false, open: "09:00", close: "18:00" });
  assert.deepEqual(hours.sunday, { closed: true, open: null, close: null });
  assert.throws(() => buildMerchantOperatingHours({ get: () => null }), /at least one day/);
});

test("merchant application wizard and store settings persist hours and images through reviewed backend paths", async () => {
  const workspace = await readFile(new URL("../src/partner-workspaces.js", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261203120000_merchant_store_hours_and_images.sql", import.meta.url), "utf8");
  const signer = await readFile(new URL("../api/cloudinary/store-image-signature.js", import.meta.url), "utf8");
  const catalog = await readFile(new URL("../src/services/catalog.mjs", import.meta.url), "utf8");
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");

  assert.match(workspace, /merchant-step-navigation/);
  assert.match(workspace, /merchantApplicationWizard\(false\)/);
  assert.match(workspace, /merchant_update_store_profile_extended/);
  assert.match(workspace, /submit_role_application/);
  assert.match(workspace, /buildMerchantOperatingHours\(fd\)/);
  assert.match(workspace, /store-image-signature/);
  assert.match(signer, /auth\/v1\/user/);
  assert.match(signer, /owner_id=eq\./);
  assert.match(signer, /CLOUDINARY_API_SECRET/);
  assert.doesNotMatch(signer, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(migration, /role_applications_merchant_details_check/);
  assert.match(migration, /private\.is_valid_merchant_operating_hours/);
  assert.match(migration, /private\.is_valid_merchant_image_url/);
  assert.match(migration, /create or replace function public\.submit_role_application/);
  assert.match(migration, /create or replace function public\.review_role_application/);
  assert.match(migration, /create or replace function public\.merchant_update_store_profile_extended/);
  assert.match(migration, /create or replace function public\.merchant_update_store_location/);
  assert.match(catalog, /"operating_hours"/);
  assert.match(app, /Opening hours · local campus time/);
});

test("focused store profile RPC is owner-scoped, audited, and authenticated-only", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261203170000_merchant_store_profile_rpc.sql", import.meta.url), "utf8");

  assert.match(migration, /create or replace function public\.merchant_update_store_profile_extended/);
  assert.match(migration, /security definer\s+set search_path to ''/);
  assert.match(migration, /private\.is_current_user_active\(\)/);
  assert.match(migration, /private\.has_approved_role\('merchant'::public\.univery_role\)/);
  assert.match(migration, /owner_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /private\.is_valid_merchant_image_url/);
  assert.match(migration, /insert into public\.audit_logs/);
  assert.match(migration, /revoke all on function public\.merchant_update_store_profile_extended[\s\S]*from public, anon/);
  assert.match(migration, /grant execute on function public\.merchant_update_store_profile_extended[\s\S]*to authenticated/);
});
