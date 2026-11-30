import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("merchant image RPC rejects non-Cloudinary, non-image-upload, and cross-store URLs", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261130062500_merchant_product_cloudinary_image_update.sql", import.meta.url), "utf8");
  assert.ok(migration.includes("length(v_url)>2048"));
  assert.ok(migration.includes("not starts_with(v_url,'https://res.cloudinary.com/')"));
  assert.ok(migration.includes("position('/image/upload/' in v_url)=0"));
  assert.ok(migration.includes("v_url !~ '/univery/merchant-products/'"));
  assert.ok(migration.includes("position('/univery/merchant-products/'||v_business_id::text||'/' in v_url)=0"));
  assert.ok(migration.includes("v_owner_id<>auth.uid()"));
  assert.ok(migration.includes("v_status<>'approved'"));
});

test("product image signer limits signed uploads to the authenticated approved store", async () => {
  const endpoint = await readFile(new URL("../api/cloudinary/product-image-signature.js", import.meta.url), "utf8");
  assert.ok(endpoint.includes('"/auth/v1/user"'));
  assert.ok(endpoint.includes('owner_id=eq.'));
  assert.ok(endpoint.includes('status!=="approved"'));
  assert.ok(endpoint.includes('"univery/merchant-products/"+businessId'));
  assert.ok(endpoint.includes("crypto.randomUUID()"));
  assert.ok(endpoint.includes("CLOUDINARY_API_SECRET"));
  assert.ok(!endpoint.includes("SUPABASE_SERVICE_ROLE_KEY"));
});
