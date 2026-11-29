const {
  authenticate, supabaseRest, sendJson, APP_URL
} = require("../_lib/paystack");

module.exports = async function initializePaystack(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed." });
  try {
    const user = await authenticate(req);
    const body = await require("../_lib/paystack").readJsonBody(req);
    const orderId = String(body.orderId || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) return sendJson(res, 400, { error: "A valid order is required." });

    const orders = await supabaseRest(
      "orders?select=id,customer_id,status,payment_status,total_kobo,payment_expires_at&id=eq." +
      encodeURIComponent(orderId) + "&customer_id=eq." + encodeURIComponent(user.id) + "&limit=1"
    );
    const order = orders?.[0];
    if (!order) return sendJson(res, 404, { error: "Order not found." });
    if (order.status !== "awaiting_payment" || order.payment_status !== "pending") {
      return sendJson(res, 409, { error: "This order is no longer awaiting payment." });
    }
    const total = Number(order.total_kobo);
    if (!Number.isSafeInteger(total) || total < 100) return sendJson(res, 400, { error: "The order total is invalid." });
    if (order.payment_expires_at && Date.parse(order.payment_expires_at) <= Date.now()) {
      return sendJson(res, 410, { error: "This order has expired. Return to your bag and place it again." });
    }

    const activeRows = await supabaseRest(
      "payment_transactions?select=id,reference,status,authorization_url,expires_at,created_at&order_id=eq." +
      encodeURIComponent(order.id) + "&status=in.(initializing,initialized)&order=created_at.desc&limit=1"
    );
    const active = activeRows?.[0];
    if (active?.status === "initialized" && active.authorization_url && (!active.expires_at || Date.parse(active.expires_at) > Date.now())) {
      return sendJson(res, 200, { authorizationUrl: active.authorization_url, reference: active.reference });
    }
    if (active?.status === "initializing" && Date.now() - Date.parse(active.created_at) < 120000) {
      return sendJson(res, 409, { error: "Payment is already being prepared. Please wait a moment." });
    }
    if (active) {
      await supabaseRest("payment_transactions?id=eq." + encodeURIComponent(active.id), {
        method: "PATCH",
        body: { status: "failed", failure_message: "Payment initialization timed out." }
      });
    }

    const reference = "UNI-" + order.id.replace(/-/g, "").slice(0, 18).toUpperCase() + "-" + require("node:crypto").randomBytes(5).toString("hex").toUpperCase();
    let transaction;
    try {
      const inserted = await supabaseRest("payment_transactions", {
        method: "POST",
        body: {
          order_id: order.id,
          customer_id: user.id,
          reference,
          amount_kobo: total,
          currency: "NGN",
          status: "initializing",
          expires_at: new Date(Date.now() + 20 * 60 * 1000).toISOString()
        }
      });
      transaction = inserted?.[0];
    } catch (error) {
      if (error.statusCode === 409) return sendJson(res, 409, { error: "A payment attempt is already active. Refresh your bag and try again." });
      throw error;
    }
    if (!transaction?.id) throw new Error("Could not create a payment attempt.");

    try {
      const response = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { Authorization: "Bearer " + process.env.PAYSTACK_SECRET_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user.email,
          amount: total,
          currency: "NGN",
          reference,
          callback_url: APP_URL + "/api/paystack/callback",
          metadata: { order_id: order.id, customer_id: user.id, platform: "UNIVERY" }
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.status || !result?.data?.authorization_url) {
        throw new Error(result?.message || "Paystack could not start checkout.");
      }
      await supabaseRest("payment_transactions?id=eq." + encodeURIComponent(transaction.id), {
        method: "PATCH",
        body: {
          status: "initialized",
          authorization_url: result.data.authorization_url,
          access_code: result.data.access_code || null,
          expires_at: new Date(Date.now() + 20 * 60 * 1000).toISOString()
        }
      });
      return sendJson(res, 200, { authorizationUrl: result.data.authorization_url, reference });
    } catch (error) {
      await supabaseRest("payment_transactions?id=eq." + encodeURIComponent(transaction.id), {
        method: "PATCH",
        body: { status: "failed", failure_message: String(error.message || "Paystack initialization failed.").slice(0, 300) }
      }).catch(() => {});
      throw error;
    }
  } catch (error) {
    return sendJson(res, error.statusCode || 500, { error: error.message || "Could not initialize payment." });
  }
};
