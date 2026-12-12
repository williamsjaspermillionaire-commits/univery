const crypto = require("node:crypto");

const APP_URL = (process.env.APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://univery.vercel.app").replace(/\/$/, "");
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY || "";
const PAYSTACK_WEBHOOK_SECRET = process.env.PAYSTACK_WEBHOOK_SECRET || "";

function sendJson(res, status, payload) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function isValidPaystackSecret(secret = PAYSTACK_SECRET) {
  return /^sk_(?:test|live)_[A-Za-z0-9]+$/.test(String(secret || ""));
}

function requireServerConfig() {
  if (!SUPABASE_URL || !SERVICE_KEY || !isValidPaystackSecret()) {
    const error = new Error("Payment service is not configured with a valid Paystack test or live secret key.");
    error.statusCode = 503;
    throw error;
  }
}

function bearerToken(req) {
  const header = String(req.headers.authorization || "");
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

async function authenticate(req) {
  requireServerConfig();
  const token = bearerToken(req);
  if (!token) {
    const error = new Error("Sign in to continue.");
    error.statusCode = 401;
    throw error;
  }
  const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + token }
  });
  const user = await response.json().catch(() => null);
  if (!response.ok || !user?.id || !user?.email) {
    const error = new Error("Your session is invalid or has expired. Sign in again.");
    error.statusCode = 401;
    throw error;
  }
  return user;
}

async function supabaseRest(path, options = {}) {
  requireServerConfig();
  const response = await fetch(SUPABASE_URL + "/rest/v1/" + path, {
    method: options.method || "GET",
    headers: {
      apikey: SERVICE_KEY,
      Authorization: "Bearer " + SERVICE_KEY,
      "Content-Type": "application/json",
      Prefer: options.prefer || "return=representation",
      ...(options.headers || {})
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) {
    const error = new Error(data?.message || data?.hint || "Database request failed.");
    error.statusCode = response.status;
    error.details = data;
    throw error;
  }
  return data;
}

async function callFinalize(reference) {
  return supabaseRest("rpc/finalize_paystack_payment", {
    method: "POST",
    body: { p_reference: reference },
    prefer: "return=representation"
  });
}

async function verifyWithPaystack(reference) {
  const response = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
    headers: { Authorization: "Bearer " + PAYSTACK_SECRET }
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.status || !result?.data) {
    const error = new Error(result?.message || "Could not verify this payment with Paystack.");
    error.statusCode = 502;
    throw error;
  }
  return result.data;
}

function validateSuccessfulCharge(charge, transaction) {
  const chargeAmount = Number(charge?.amount);
  const transactionAmount = Number(transaction?.amount_kobo);
  return Boolean(
    charge &&
    transaction &&
    charge.status === "success" &&
    charge.reference === transaction.reference &&
    String(charge.currency || "").trim().toUpperCase() === "NGN" &&
    String(transaction.currency || "").trim().toUpperCase() === "NGN" &&
    Number.isSafeInteger(chargeAmount) &&
    Number.isSafeInteger(transactionAmount) &&
    chargeAmount > 0 &&
    chargeAmount === transactionAmount
  );
}

async function readRawBody(req, maxBytes = 1024 * 1024) {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > maxBytes) { const error = new Error("Webhook payload is too large."); error.statusCode = 413; throw error; }
    return req.body;
  }
  if (typeof req.body === "string") {
    const raw = Buffer.from(req.body);
    if (raw.length > maxBytes) { const error = new Error("Webhook payload is too large."); error.statusCode = 413; throw error; }
    return raw;
  }
  return await new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let oversized = false;
    req.on("data", (chunk) => {
      if (oversized) return;
      const part = Buffer.from(chunk);
      size += part.length;
      if (size > maxBytes) {
        oversized = true;
        chunks.length = 0;
        return;
      }
      chunks.push(part);
    });
    req.on("end", () => oversized
      ? reject(Object.assign(new Error("Webhook payload is too large."), { statusCode: 413 }))
      : resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
  const raw = await readRawBody(req);
  try { return JSON.parse(raw.toString("utf8")); } catch {
    const error = new Error("A valid JSON request body is required.");
    error.statusCode = 400;
    throw error;
  }
}

function safeHexMatch(expectedHex, suppliedHex) {
  const supplied = String(suppliedHex || "").trim().toLowerCase();
  if (!/^[a-f0-9]{128}$/.test(supplied)) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const received = Buffer.from(supplied, "hex");
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

function verifyWebhookSignature(rawBody, headers = {}) {
  const paystackSignature = String(headers["paystack-signature"] || "");
  if (paystackSignature && PAYSTACK_WEBHOOK_SECRET) {
    const fields = paystackSignature.split(",").map((part) => part.trim());
    const timestampField = fields.find((part) => part.startsWith("t="));
    const timestamp = timestampField ? Number(timestampField.slice(2)) : NaN;
    if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
    const signatures = fields.filter((part) => part.startsWith("v1="))
      .map((part) => part.slice(3).split(":").pop());
    const expected = crypto.createHmac("sha512", PAYSTACK_WEBHOOK_SECRET)
      .update(String(timestamp) + ".").update(rawBody).digest("hex");
    if (signatures.some((signature) => safeHexMatch(expected, signature))) return true;
  }

  const legacySignature = String(headers["x-paystack-signature"] || "");
  if (!legacySignature || !PAYSTACK_SECRET) return false;
  const legacyExpected = crypto.createHmac("sha512", PAYSTACK_SECRET).update(rawBody).digest("hex");
  return safeHexMatch(legacyExpected, legacySignature);
}

module.exports = {
  APP_URL, SUPABASE_URL, SERVICE_KEY, PAYSTACK_SECRET,
  sendJson, requireServerConfig, isValidPaystackSecret, authenticate, supabaseRest,
  callFinalize, verifyWithPaystack, validateSuccessfulCharge,
  readRawBody, readJsonBody, verifyWebhookSignature
};
