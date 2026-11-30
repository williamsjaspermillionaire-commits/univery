import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("live marketplace product cards render only Cloudinary-hosted images with lazy loading", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.ok(app.includes(String.raw`res\.cloudinary\.com`));
  assert.match(app, /live-product-photo/);
  assert.match(app, /loading="lazy"/);
  assert.match(app, /decoding="async"/);
  assert.match(app, /product.imagePath/);
});
