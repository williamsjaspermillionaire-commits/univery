const PAYSTACK_REFERENCE = /^unv_[A-Za-z0-9._=-]{20,80}$/;
const PAYSTACK_SIGNATURE_HEX = /^[a-f0-9]{128}$/;
const PAYSTACK_EVENT_NAME = /^[a-z][a-z0-9._-]{1,70}$/i;
const MAX_WEBHOOK_SKEW_SECONDS = 300;

export function isPaystackTestSecret(value) {
  return typeof value === "string" && /^sk_test_[A-Za-z0-9_-]{12,}$/.test(value);
}

export function isPaystackWebhookSecret(value) {
  return typeof value === "string" && /^whsec_[A-Za-z0-9_-]{12,}$/.test(value);
}

export function isPaystackReference(value) {
  return typeof value === "string" && PAYSTACK_REFERENCE.test(value);
}

export function isPaystackCheckoutUrl(value) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "checkout.paystack.com" &&
      /^\/[A-Za-z0-9_-]+$/.test(url.pathname) && !url.search && !url.hash;
  } catch {
    return false;
  }
}

export function normalizePaystackStatus(value) {
  if (value === "success") return "success";
  if (value === "failed") return "failed";
  if (value === "abandoned") return "abandoned";
  return "pending";
}

export function parsePaystackSignatureHeader(header, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof header !== "string" || !Number.isSafeInteger(nowSeconds)) return null;
  let timestamp = null;
  const signatures = [];

  for (const rawPart of header.split(",")) {
    const [key, ...rest] = rawPart.trim().split("=");
    const value = rest.join("=");
    if (key === "t") {
      if (timestamp !== null || !/^\d{1,12}$/.test(value)) return null;
      timestamp = Number(value);
    } else if (key === "v1") {
      const separator = value.indexOf(":");
      if (separator <= 0) continue;
      const keyId = value.slice(0, separator);
      const signature = value.slice(separator + 1);
      if (/^whk_[A-Za-z0-9_-]+$/.test(keyId) && PAYSTACK_SIGNATURE_HEX.test(signature)) {
        signatures.push({ keyId, signature });
      }
    }
  }

  if (timestamp === null || signatures.length === 0 || Math.abs(nowSeconds - timestamp) > MAX_WEBHOOK_SKEW_SECONDS) {
    return null;
  }
  return { timestamp, signatures };
}

export function constantTimeEqualHex(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

export async function hmacSha512Hex(message, secret, subtle = globalThis.crypto?.subtle) {
  if (typeof message !== "string" || typeof secret !== "string" || !secret || !subtle?.importKey || !subtle?.sign) {
    throw new TypeError("Webhook signing is not configured.");
  }
  const key = await subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"]
  );
  const signature = await subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Validates the modern Paystack-Signature header against the exact received
 * body. The callback is deliberately timestamp-bounded to prevent replay.
 */
export async function verifyPaystackWebhookSignature({
  rawBody,
  signatureHeader,
  webhookSecret,
  nowSeconds = Math.floor(Date.now() / 1000),
  subtle = globalThis.crypto?.subtle
} = {}) {
  if (typeof rawBody !== "string" || !isPaystackWebhookSecret(webhookSecret)) return false;
  const parsed = parsePaystackSignatureHeader(signatureHeader, nowSeconds);
  if (!parsed) return false;
  const expected = await hmacSha512Hex(`${parsed.timestamp}.${rawBody}`, webhookSecret, subtle);
  return parsed.signatures.some(({ signature }) => constantTimeEqualHex(expected, signature));
}

export function paystackEventKey(eventType, reference) {
  if (typeof eventType !== "string" || !PAYSTACK_EVENT_NAME.test(eventType) || !isPaystackReference(reference)) {
    throw new TypeError("Invalid Paystack event key data.");
  }
  return `paystack:${eventType}:${reference}`;
}

export async function sha256Hex(input, subtle = globalThis.crypto?.subtle) {
  if (typeof input !== "string" || !subtle?.digest) throw new TypeError("Hashing is not configured.");
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function trustedPaystackVerification(payload, expectedReference) {
  const data = payload?.data;
  const amount = typeof data?.amount === "number" ? data.amount : Number(data?.amount);
  const transactionId = data?.id == null ? "" : String(data.id);
  const paidAt = typeof data?.paid_at === "string" ? data.paid_at : null;
  if (payload?.status !== true || !data || data.domain !== "test" ||
      data.reference !== expectedReference || !isPaystackReference(data.reference) ||
      !Number.isSafeInteger(amount) || amount < 1 ||
      data.currency !== "NGN" || !/^[0-9]{1,80}$/.test(transactionId)) {
    throw new TypeError("Paystack verification did not match the pending order.");
  }
  if (normalizePaystackStatus(data.status) === "success" && (!paidAt || Number.isNaN(Date.parse(paidAt)))) {
    throw new TypeError("Successful Paystack verification did not include a paid time.");
  }
  const gatewayResponse = typeof data.gateway_response === "string"
    ? data.gateway_response.slice(0, 500)
    : null;
  return {
    reference: data.reference,
    transactionId,
    status: normalizePaystackStatus(data.status),
    amountKobo: amount,
    currency: data.currency,
    paidAt,
    gatewayResponse
  };
}
