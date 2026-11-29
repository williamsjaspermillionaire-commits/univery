const crypto = require("node:crypto");

const APP_URL = (process.env.APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://univery.vercel.app").replace(/\/$/, "");
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY || "";

function sendJson(res, status, payload) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function requireServerConfig() {
  if (!SUPABASE_URL || !SERVICE_KEY || !PAYSTACK_SECRET) {
    const error = new Error("Payment service is not configured.");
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
  return Boolean(
    charge &&
    charge.status === "success" &&
    charge.reference === transaction.reference &&
    String(charge.currency || "").toUpperCase() === "NGN" &&
    Number(charge.amount) === Number(transaction.amount_kobo)
  );
}

async function readRawBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") return Buffer.from(req.body);
  return await new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => resolve(Buffer.concat(chunks)));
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

function verifyWebhookSignature(rawBody, signature) {
  if (!signature || !PAYSTACK_SECRET) return false;
  const expected = crypto.createHmac("sha512", PAYSTACK_SECRET).update(rawBody).digest("hex");
  const supplied = String(signature).trim().toLowerCase();
  if (!/^[a-f0-9]{128}$/.test(supplied)) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(supplied, "hex"));
}

module.exports = {
  APP_URL, SUPABASE_URL, SERVICE_KEY, PAYSTACK_SECRET,
  sendJson, requireServerConfig, authenticate, supabaseRest,
  callFinalize, verifyWithPaystack, validateSuccessfulCharge,
  readRawBody, readJsonBody, verifyWebhookSignature
};
