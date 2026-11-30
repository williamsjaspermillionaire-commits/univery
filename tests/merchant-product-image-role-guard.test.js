const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const migration = fs.readFileSync(
  path.join(root, "supabase", "migrations", "20261130090000_require_active_merchant_for_product_images.sql"),
  "utf8"
);

test("product image updates require an active account and approved merchant role", () => {
  assert.match(migration, /security definer/i);
  assert.match(migration, /set search_path = ''/i);
  assert.match(migration, /private\.is_current_user_active\(\)/i);
  assert.match(migration, /private\.has_approved_role\('merchant'::public\.univery_role\)/i);
  assert.match(migration, /b\.owner_id <> v_user_id/i);
  assert.match(migration, /b\.status <> 'approved'/i);
  assert.match(migration, /for update of p/i);
  assert.match(migration, /starts_with\(v_url, 'https:\/\/res\.cloudinary\.com\/'\)/i);
  assert.match(migration, /position\('\/univery\/merchant-products\/' \|\| v_business_id::text \|\| '\/' in v_url\) = 0/i);
  assert.match(migration, /revoke all on function public\.merchant_update_product_image\(uuid, text\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.merchant_update_product_image\(uuid, text\) to authenticated/i);
});
