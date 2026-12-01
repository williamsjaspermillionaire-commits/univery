import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("live marketplace product cards render only Cloudinary-hosted images with lazy loading", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /isSafeCloudinaryImageUrl\(product\.imagePath\)/);
  assert.match(app, /live-product-photo/);
  assert.match(app, /loading="lazy"/);
  assert.match(app, /decoding="async"/);
  assert.match(app, /product.imagePath/);
});

test("live merchant cards and storefronts use only connected Cloudinary media", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /isSafeCloudinaryImageUrl\(business\.coverPath\)/);
  assert.match(app, /isSafeCloudinaryImageUrl\(business\.logoPath\)/);
  assert.match(app, /live-merchant-photo/);
  assert.match(app, /live-store-cover/);
});

test("merchant product thumbnails escape image URLs and lazy-load", async () => {
  const workspace = await readFile(new URL("../src/partner-workspaces.js", import.meta.url), "utf8");
  assert.match(workspace, /partner-product-thumb/);
  assert.match(workspace, /esc\(p\.image_path\)/);
  assert.match(workspace, /loading="lazy" decoding="async"/);
  assert.ok(workspace.includes("esc(p.name)"));
});
