const crypto = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");

const PAYSTACK_API = "https://api.paystack.co";
const APP_URL = (process.env.APP_URL || "https://univery.vercel.app").replace(/\/$/, "");

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function method(req, res, allowed) {
  if (!allowed.includes(req.method)) {
    res.setHeader("Allow", allowed.join(", "));
    json(res, 405, { error: "Method not allowed." });
    return false;
  }
  return true;
}

function getDatabase() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Server payment configuration is incomplete.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

function paystackSecret() {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret || !secret.startsWith("sk_test_")) {
    throw new Error("Paystack test credentials are not configured.");
  }
  return secret;
}

function bearerToken(req) {
  const header = req.headers.authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : "";
}

async function authenticatedRequest(req) {
  const token = bearerToken(req);
  if (!token) {
    const error = new Error("Sign in to continue.");
    error.statusCode = 401;
    throw error;
  }
  const db = getDatabase();
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user?.id) {
    const authError = new Error("Your sign-in session is invalid. Sign in again.");
    authError.statusCode = 401;
    throw authError;
  }
  return { db, user: data.user };
}

function requestBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch (_) { return {}; }
  }
  return {};
}

function validReference(value) {
  return typeof value === "string" && value.length <= 100 && /^[A-Za-z0-9.=-]+$/.test(value);
}

async function paystackRequest(path, options = {}) {
  const response = await fetch(PAYSTACK_API + path, {
    method: options.method || "GET",
    headers: {
      Authorization: "Bearer " + paystackSecret(),
      "Content-Type": "application/json"
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {})
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.status !== true) {
    const error = new Error(payload.message || "Paystack could not process the request.");
    error.statusCode = response.status >= 500 ? 502 : 400;
    throw error;
  }
  return payload.data;
}

async function verifyAndFinalize(db, reference, expectedCustomerId) {
  if (!validReference(reference)) throw new Error("Invalid payment reference.");
  const { data: transaction, error: txError } = await db.from("payment_transactions")
    .select("id,order_id,customer_id,reference,amount_kobo,currency,status")
    .eq("reference", reference)
    .maybeSingle();
  if (txError) throw txError;
  if (!transaction || transaction.customer_id !== expectedCustomerId) {
    const error = new Error("Payment reference was not found for this account.");
    error.statusCode = 404;
    throw error;
  }
  if (transaction.status === "success") {
    const { data: order } = await db.from("orders").select("id,payment_status,status")
      .eq("id", transaction.order_id).maybeSingle();
    if (order?.payment_status === "paid") return { status: "paid", orderId: order.id };
  }

  const payment = await paystackRequest("/transaction/verify/" + encodeURIComponent(reference));
  const amount = Number(payment.amount);
  if (payment.reference !== reference || payment.currency !== "NGN" ||
      amount !== Number(transaction.amount_kobo) || payment.status !== "success") {
    if (["failed", "abandoned"].includes(String(payment.status))) {
      await db.from("payment_transactions").update({
        status: "failed",
        failure_message: String(payment.gateway_response || payment.status).slice(0, 500),
        updated_at: new Date().toISOString()
      }).eq("id", transaction.id).neq("status", "success");
    }
    return { status: "pending" };
  }

  const { data: order, error: finalizeError } = await db.rpc("finalize_paystack_payment", {
    p_reference: reference
  });
  if (finalizeError) throw finalizeError;
  return { status: "paid", orderId: order };
}

function verifyLegacyWebhookSignature(rawBody, signature) {
  if (!signature || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  const expected = crypto.createHmac("sha512", paystackSecret()).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && crypto.timingSafeEqual(expected, received);
}

async function readRawBody(req, maxBytes = 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("Webhook payload is too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

module.exports = {
  APP_URL, json, method, getDatabase, bearerToken, authenticatedRequest,
  requestBody, validReference, paystackRequest, verifyAndFinalize,
  verifyLegacyWebhookSignature, readRawBody
};
