export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = Object.freeze({
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
});

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function imageMimeFromBytes(bytes) {
  if (!(bytes instanceof Uint8Array)) return null;

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e &&
    bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export function validateImageUpload({ declaredMime, bytes, maxBytes = MAX_IMAGE_BYTES } = {}) {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    return { ok: false, reason: "empty" };
  }
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || bytes.length > maxBytes) {
    return { ok: false, reason: "size" };
  }
  if (!Object.hasOwn(ALLOWED_IMAGE_TYPES, declaredMime)) {
    return { ok: false, reason: "type" };
  }
  const detectedMime = imageMimeFromBytes(bytes);
  if (!detectedMime || detectedMime !== declaredMime) {
    return { ok: false, reason: "content" };
  }
  return { ok: true, mime: detectedMime, extension: ALLOWED_IMAGE_TYPES[detectedMime] };
}

export function cloudinaryFolderFor(kind, { userId, businessId } = {}) {
  if (!isUuid(userId)) throw new TypeError("A valid authenticated user id is required.");

  if (kind === "avatar") return `univery/profiles/${userId}`;
  if (kind === "rider-photo") return `univery/riders/${userId}`;
  if (kind === "promotion") return "univery/promotions";

  if (!isUuid(businessId)) throw new TypeError("A valid business id is required for this upload.");
  if (kind === "merchant-logo") return `univery/merchants/logos/${businessId}`;
  if (kind === "merchant-store") return `univery/merchants/stores/${businessId}`;
  if (kind === "product-image") return `univery/products/${businessId}`;

  // Identity documents are intentionally rejected. They need private storage,
  // access-controlled review, and a database lifecycle before uploads exist.
  throw new TypeError("This upload type is not supported.");
}

export async function signCloudinaryParams(params, apiSecret, subtle = globalThis.crypto?.subtle) {
  if (!params || typeof params !== "object" || Array.isArray(params)) {
    throw new TypeError("Upload parameters must be an object.");
  }
  if (typeof apiSecret !== "string" || !apiSecret.trim() || !subtle?.digest) {
    throw new TypeError("Cloudinary signing is not configured.");
  }

  const excluded = new Set(["api_key", "cloud_name", "file", "resource_type", "signature"]);
  const normalized = Object.entries(params)
    .filter(([key, value]) => !excluded.has(key) && value != null && value !== "")
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${String(value)}`)
    .join("&");

  if (!normalized) throw new TypeError("At least one signed upload parameter is required.");

  const digest = await subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${normalized}${apiSecret}`)
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
