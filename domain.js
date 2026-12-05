(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.UniveryDomain = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TRANSITIONS = Object.freeze({
    PLACED: ["MERCHANT_ACCEPTED", "REJECTED", "CANCELLED"],
    MERCHANT_ACCEPTED: ["PREPARING", "CANCELLED"],
    PREPARING: ["READY_FOR_PICKUP", "CANCELLED"],
    READY_FOR_PICKUP: ["RIDER_ASSIGNED"],
    RIDER_ASSIGNED: ["RIDER_ARRIVING"],
    RIDER_ARRIVING: ["PICKED_UP"],
    PICKED_UP: ["IN_TRANSIT"],
    IN_TRANSIT: ["ARRIVING"],
    ARRIVING: ["DELIVERED"],
    DELIVERED: ["COMPLETED"]
  });
  const TERMINAL = new Set(["COMPLETED", "CANCELLED", "REJECTED"]);
  const active = (status) => !TERMINAL.has(status);
  const iso = (value) => new Date(value == null ? Date.now() : value).toISOString();

  function assertTransition(order, next) {
    if (!order) throw new Error("Order not found.");
    if (!(TRANSITIONS[order.status] || []).includes(next)) {
      throw new Error("That order update isn’t allowed from its current status.");
    }
  }

  function transition(order, next, actor, at) {
    assertTransition(order, next);
    order.status = next;
    if (!Array.isArray(order.history)) order.history = [];
    order.history.push({ status: next, at: iso(at), actor });
    return order;
  }

  function calculateTotals(cart, catalog, merchantsById) {
    if (!Array.isArray(cart) || cart.length === 0) {
      return { subtotal: 0, delivery: 0, service: 0, total: 0 };
    }
    const productsById = new Map(catalog.map((product) => [product.id, product]));
    const rows = cart.map((row) => {
      const product = productsById.get(row.productId);
      if (!product) throw new Error("A cart item is no longer available.");
      if (!Number.isSafeInteger(product.price) || product.price < 0) throw new Error("Product price is invalid.");
      if (!Number.isSafeInteger(row.qty) || row.qty < 1) throw new Error("Item quantity is invalid.");
      return { product, row };
    });
    const merchantId = rows[0].product.merchant;
    if (rows.some((line) => line.product.merchant !== merchantId)) {
      throw new Error("A cart can only contain items from one merchant.");
    }
    const subtotal = rows.reduce((sum, line) => sum + line.product.price * line.row.qty, 0);
    if (!Number.isSafeInteger(subtotal)) throw new Error("Order subtotal is too large.");
    const merchant = merchantsById.find((item) => item.id === merchantId);
    const delivery = merchant ? merchant.fee : 0;
    const service = subtotal < 10000 ? 50 : 100;
    const serviceVat = Math.round(service * 750 / 10750 * 100) / 100;
    return { subtotal, delivery, service, serviceVat, total: subtotal + delivery + service };
  }

  function generateCode() {
    const cryptoApi = typeof globalThis !== "undefined" && globalThis.crypto
      ? globalThis.crypto
      : (typeof crypto !== "undefined" ? crypto : null);
    if (cryptoApi && typeof cryptoApi.getRandomValues === "function") {
      const values = new Uint32Array(1);
      cryptoApi.getRandomValues(values);
      return String(100000 + (values[0] % 900000));
    }
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  function assertCode(order, supplied, expected, used, expiresAt, at) {
    if (!expected || supplied !== expected) throw new Error("Verification code didn’t match.");
    if (used) throw new Error("This verification code has already been used.");
    if (!expiresAt || new Date(expiresAt).getTime() <= new Date(at).getTime()) {
      throw new Error("This verification code has expired.");
    }
    if (!order.id) throw new Error("Order reference is missing.");
  }

  function assignRider(orders, orderId, riderId, at, code, expiresAt) {
    const order = orders.find((item) => item.id === orderId);
    if (!order || order.status !== "READY_FOR_PICKUP") throw new Error("This delivery is no longer available.");
    if (orders.some((item) => item.id !== orderId && item.riderId === riderId && active(item.status))) {
      throw new Error("Finish your active delivery before accepting another.");
    }
    order.riderId = riderId;
    order.pickupRiderId = riderId;
    order.pickupCode = code || generateCode();
    order.pickupExpiresAt = iso(expiresAt == null ? new Date(at).getTime() + 8 * 60 * 1000 : expiresAt);
    transition(order, "RIDER_ASSIGNED", "rider-demo", at);
    return order;
  }

  function verifyPickup(order, options) {
    const riderId = options.riderId;
    const at = options.at == null ? Date.now() : options.at;
    if (!order || order.status !== "RIDER_ASSIGNED") throw new Error("This order is not ready for pickup verification.");
    if (!order.riderId || order.riderId !== riderId || order.pickupRiderId !== riderId) {
      throw new Error("This pickup is not assigned to this rider.");
    }
    assertCode(order, String(options.code || ""), order.pickupCode, order.pickupUsed, order.pickupExpiresAt, at);
    order.pickupUsed = true;
    order.pickupUsedAt = iso(at);
    transition(order, "RIDER_ARRIVING", "rider-demo", at);
    transition(order, "PICKED_UP", "pickup-verification", at);
    return order;
  }

  function verifyDelivery(order, options) {
    const riderId = options.riderId;
    const at = options.at == null ? Date.now() : options.at;
    if (!order || !["PICKED_UP", "IN_TRANSIT", "ARRIVING"].includes(order.status)) {
      throw new Error("This order is not ready for delivery verification.");
    }
    if (!order.riderId || order.riderId !== riderId) throw new Error("This order is not assigned to this rider.");
    assertCode(order, String(options.code || ""), order.deliveryCode, order.deliveryUsed, order.deliveryExpiresAt, at);
    order.deliveryUsed = true;
    order.deliveryUsedAt = iso(at);
    if (order.status === "PICKED_UP") transition(order, "IN_TRANSIT", "rider-demo", at);
    if (order.status === "IN_TRANSIT") transition(order, "ARRIVING", "rider-demo", at);
    transition(order, "DELIVERED", "delivery-verification", at);
    transition(order, "COMPLETED", "rider-demo", at);
    return order;
  }

  return Object.freeze({
    transitions: TRANSITIONS,
    isActiveStatus: active,
    assertTransition,
    transition,
    calculateTotals,
    generateCode,
    assignRider,
    verifyPickup,
    verifyDelivery
  });
});
