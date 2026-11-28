import test from "node:test";
import assert from "node:assert/strict";
import {
  cloudinaryFolderFor,
  imageMimeFromBytes,
  signCloudinaryParams,
  validateImageUpload
} from "../supabase/functions/_shared/cloudinary-upload.mjs";

const userId = "0e7bcd20-9b6f-4fd4-9f49-e0fdb0574559";
const businessId = "6c3d822a-6af9-4eb7-95fc-58cd91fa6d67";

test("recognizes only supported raster image signatures", () => {
  assert.equal(imageMimeFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0x00])), "image/jpeg");
  assert.equal(imageMimeFromBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
  assert.equal(imageMimeFromBytes(new TextEncoder().encode("RIFFxxxxWEBP")), "image/webp");
  assert.equal(imageMimeFromBytes(new TextEncoder().encode("<svg/>")), null);
});

test("rejects empty, oversized, disallowed, and MIME-mismatched uploads", () => {
  assert.deepEqual(validateImageUpload({ declaredMime: "image/png", bytes: new Uint8Array() }), { ok: false, reason: "empty" });
  assert.equal(validateImageUpload({ declaredMime: "image/png", bytes: new Uint8Array(16), maxBytes: 12 }).reason, "size");
  assert.equal(validateImageUpload({ declaredMime: "image/svg+xml", bytes: new TextEncoder().encode("<svg/>") }).reason, "type");
  assert.equal(validateImageUpload({ declaredMime: "image/png", bytes: new Uint8Array([0xff, 0xd8, 0xff]) }).reason, "content");
});

test("returns a validated type and extension for a small image", () => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0x00]);
  assert.deepEqual(validateImageUpload({ declaredMime: "image/jpeg", bytes }), {
    ok: true,
    mime: "image/jpeg",
    extension: "jpg"
  });
});

test("maps known asset kinds to fixed Cloudinary folders and blocks arbitrary/private kinds", () => {
  assert.equal(cloudinaryFolderFor("avatar", { userId }), `univery/profiles/${userId}`);
  assert.equal(cloudinaryFolderFor("merchant-logo", { userId, businessId }), `univery/merchants/logos/${businessId}`);
  assert.equal(cloudinaryFolderFor("product-image", { userId, businessId }), `univery/products/${businessId}`);
  assert.throws(() => cloudinaryFolderFor("../../private", { userId, businessId }), /not supported/i);
  assert.throws(() => cloudinaryFolderFor("merchant-logo", { userId, businessId: "other" }), /business id/i);
});

test("signs deterministic sorted upload parameters and omits client-only fields", async () => {
  const params = {
    timestamp: "173719931",
    public_id: "univery-example",
    folder: "univery/profiles/example",
    api_key: "not-signed",
    file: "not-signed",
    resource_type: "not-signed"
  };
  const first = await signCloudinaryParams(params, "unit-test-secret");
  const second = await signCloudinaryParams({ ...params, folder: params.folder, public_id: params.public_id }, "unit-test-secret");
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(first, second);
  assert.notEqual(first, await signCloudinaryParams({ ...params, public_id: "different" }, "unit-test-secret"));
});
