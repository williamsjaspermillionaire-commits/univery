const { sendJson, APP_URL } = require("../_lib/paystack");

module.exports = function paystackCallback(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed." });
  const reference = String(req.query?.reference || req.query?.trxref || "").trim();
  const target = new URL("/", APP_URL);
  if (/^UNI-[A-Z0-9-]{10,80}$/i.test(reference)) {
    target.searchParams.set("payment_reference", reference);
  } else {
    target.searchParams.set("payment_result", "unverified");
  }
  res.statusCode = 303;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Location", target.toString());
  res.end();
};
