import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Cloudinary merchant product uploads are signed and scoped to owned approved store", async () => {
  const api = await readFile(new URL("../api/cloudinary/product-image-signature.js", import.meta.url), "utf8");
  const workspace = await readFile(new URL("../src/partner-workspaces.js", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261130062500_merchant_product_cloudinary_image_update.sql", import.meta.url), "utf8");
  assert.match(api, /auth\/v1\/user/);
  assert.match(api, /PUBLIC_KEY/);
  assert.doesNotMatch(api, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(api, /Authorization:"Bearer "\+token/);
  assert.match(api, /owner_id=eq\./);
  assert.match(api, /status!==\"approved\"/);
  assert.match(api, /CLOUDINARY_API_SECRET/);
  assert.match(api, /createHash\(\"sha1\"\)/);
  assert.match(workspace, /uploadProductImage/);\n  assert.ok(workspace.includes("URL.revokeObjectURL"));\n  assert.match(workspace, /clearProductImagePreviewUrl/);\n  assert.match(workspace, /5\*1024\*1024/);
  assert.match(workspace, /image\/jpeg,image\/png,image\/webp/);
  assert.match(workspace, /merchant_update_product_image/);
  assert.match(migration, /auth\.uid\(\)/);
  assert.match(migration, /owner_id/);
  assert.match(migration, /starts_with\(v_url,\x27https:\/\/res\.cloudinary\.com\/\x27\)/);
  assert.match(migration, /position\(\x27\/image\/upload\/\x27 in v_url\)/);
  assert.match(migration, /merchant-products/);
});
