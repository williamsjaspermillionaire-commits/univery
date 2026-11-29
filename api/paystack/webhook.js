const {
  sendJson, readRawBody, verifyWebhookSignature, supabaseRest,
  verifyWithPaystack, validateSuccessfulCharge, callFinalize
} = require("../_lib/paystack");

module.exports = async function paystackWebhook(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed." });
  try {
    const rawBody = await readRawBody(req);
    if (!verifyWebhookSignature(rawBody, req.headers)) {
      return sendJson(res, 401, { error: "Invalid webhook signature." });
    }
    let event;
    try { event = JSON.parse(rawBody.toString("utf8")); } catch {
      return sendJson(res, 400, { error: "Invalid webhook payload." });
    }
    if (event?.event !== "charge.success") return sendJson(res, 200, { received: true });

    const reference = String(event?.data?.reference || "").trim();
    if (!reference) return sendJson(res, 400, { error: "Payment reference is missing." });
    const rows = await supabaseRest(
      "payment_transactions?select=id,order_id,customer_id,reference,amount_kobo,currency,status&reference=eq." +
      encodeURIComponent(reference) + "&limit=1"
    );
    const transaction = rows?.[0];
    if (!transaction) return sendJson(res, 200, { received: true, ignored: true });

    const charge = await verifyWithPaystack(reference);
    if (!validateSuccessfulCharge(charge, transaction)) {
      return sendJson(res, 400, { error: "Paystack verification did not match the stored order amount." });
    }
    await callFinalize(reference);
    return sendJson(res, 200, { received: true });
  } catch (error) {
    return sendJson(res, error.statusCode || 500, { error: error.statusCode === 413 ? error.message : (error.message || "Webhook processing failed.") });
  }
};
module.exports.config = { api: { bodyParser: false } };
