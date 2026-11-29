const {
  authenticate, supabaseRest, sendJson, verifyWithPaystack,
  validateSuccessfulCharge, callFinalize
} = require("../_lib/paystack");

module.exports = async function verifyPaystack(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed." });
  try {
    const user = await authenticate(req);
    const { readJsonBody } = require("../_lib/paystack");
    const body = await readJsonBody(req);
    const reference = String(body.reference || "").trim();
    if (!/^UNI-[A-Z0-9-]{10,80}$/i.test(reference)) return sendJson(res, 400, { error: "A valid payment reference is required." });

    const rows = await supabaseRest(
      "payment_transactions?select=id,order_id,customer_id,reference,amount_kobo,currency,status&reference=eq." +
      encodeURIComponent(reference) + "&customer_id=eq." + encodeURIComponent(user.id) + "&limit=1"
    );
    const transaction = rows?.[0];
    if (!transaction) return sendJson(res, 404, { error: "Payment attempt not found." });
    if (transaction.status === "success") return sendJson(res, 200, { status: "paid", orderId: transaction.order_id });

    const charge = await verifyWithPaystack(reference);
    if (!validateSuccessfulCharge(charge, transaction)) {
      return sendJson(res, 402, { error: "Paystack has not confirmed this payment. Your order remains unpaid." });
    }
    await callFinalize(reference);
    return sendJson(res, 200, { status: "paid", orderId: transaction.order_id });
  } catch (error) {
    return sendJson(res, error.statusCode || 500, { error: error.message || "Could not verify payment." });
  }
};
