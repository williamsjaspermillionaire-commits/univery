const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const MERCHANT_STATUSES = new Set(["merchant_accepted", "preparing", "ready_for_pickup"]);

const ORDER_ERRORS = [
  [/authentication required|jwt|not authenticated/iu, "AUTH_REQUIRED", "Sign in again with an active UNIVERY account."],
  [/cart not found/iu, "CART_NOT_FOUND", "Your cart is no longer available. Refresh it and try again."],
  [/choose a delivery address/iu, "ADDRESS_INVALID", "Choose a saved delivery address in this store’s campus."],
  [/store needs a precise gps pin|merchant.*precise gps pin/iu, "STORE_LOCATION_REQUIRED", "This shop’s delivery location still needs to be verified. Please try another shop for now."],
  [/customer.*precise gps pin|save your delivery address with a precise gps pin/iu, "CUSTOMER_LOCATION_REQUIRED", "Your delivery address needs a more accurate GPS pin. Edit the address and capture its location again outdoors."],
  [/delivery is not available between this store and address|active univery delivery zone/iu, "OUTSIDE_DELIVERY_ZONE", "Delivery is not available between this shop and your selected address yet. Try another address or shop."],
  [/delivery pin is outside valid geographic coordinates/iu, "INVALID_LOCATION", "The saved delivery location is invalid. Edit the address and capture its GPS pin again."],
  [/business is not accepting orders/iu, "STORE_UNAVAILABLE", "This store is not accepting orders right now."],
  [/cart is empty/iu, "CART_EMPTY", "Add an available product before placing an order."],
  [/no longer available/iu, "PRODUCT_UNAVAILABLE", "A product in your cart is no longer available. Refresh your cart."],
  [/not have enough stock/iu, "INSUFFICIENT_STOCK", "There is not enough stock for one or more cart items."],
  [/only your unpaid pending order can be cancelled/iu, "ORDER_NOT_CANCELLABLE", "Only your unpaid pending order can be cancelled."],
  [/order not found for your approved business/iu, "ORDER_NOT_FOUND", "This order is not available to your approved business."],
  [/transition is not allowed/iu, "INVALID_TRANSITION", "That order update is not allowed from its current status."]
];

export class OrderServiceError extends Error {
  constructor(code, message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = "OrderServiceError";
    this.code = code;
  }
}

function requireUuid(value, label) {
  if (typeof value !== "string" || !UUID_PATTERN.test(value.trim())) {
    throw new OrderServiceError("INVALID_INPUT", `Choose a valid ${label}.`);
  }
  return value.trim();
}

function mapBackendError(error, fallback) {
  const backendMessage = String(error?.message || "");
  const entry = ORDER_ERRORS.find(([pattern]) => pattern.test(backendMessage));
  if (entry) return new OrderServiceError(entry[1], entry[2], error);
  return new OrderServiceError("REQUEST_FAILED", fallback, error);
}

function requireClient(client) {
  if (!client || typeof client.rpc !== "function" || typeof client.auth?.getUser !== "function") {
    throw new TypeError("An authenticated Supabase client is required.");
  }
}

/**
 * Thin browser-side wrappers for server-checked commerce RPCs. IDs select a
 * resource only; ownership, account status, stock, pricing and transitions are
 * rechecked by PostgreSQL under the caller's JWT.
 */
export function createOrderService(client) {
  requireClient(client);

  async function requireSignedInUser() {
    let result;
    try {
      result = await client.auth.getUser();
    } catch (error) {
      throw new OrderServiceError("AUTH_REQUIRED", "Sign in again with an active UNIVERY account.", error);
    }
    if (result?.error) throw mapBackendError(result.error, "Sign in again with an active UNIVERY account.");
    if (!result?.data?.user?.id) {
      throw new OrderServiceError("AUTH_REQUIRED", "Sign in again with an active UNIVERY account.");
    }
  }

  async function callRpc(name, parameters, fallback) {
    await requireSignedInUser();
    let result;
    try {
      result = await client.rpc(name, parameters);
    } catch (error) {
      throw mapBackendError(error, fallback);
    }
    if (result?.error) throw mapBackendError(result.error, fallback);
    return result?.data;
  }

  async function createFromCart({ cartId, addressId, customerNote = null } = {}) {
    const pCartId = requireUuid(cartId, "cart");
    const pAddressId = requireUuid(addressId, "delivery address");
    if (customerNote !== null && (typeof customerNote !== "string" || customerNote.trim().length > 1000)) {
      throw new OrderServiceError("INVALID_INPUT", "Delivery notes must be 1,000 characters or fewer.");
    }
    const note = typeof customerNote === "string" ? customerNote.trim() || null : null;
    const orderId = await callRpc("create_order_from_cart", {
      p_cart_id: pCartId,
      p_address_id: pAddressId,
      p_customer_note: note
    }, "We could not create your order. Refresh your cart and try again.");
    if (typeof orderId !== "string" || !UUID_PATTERN.test(orderId)) {
      throw new OrderServiceError("INVALID_RESPONSE", "The order service returned an invalid order reference.");
    }
    return orderId;
  }

  async function cancelPendingOrder(orderId) {
    const pOrderId = requireUuid(orderId, "order");
    await callRpc("cancel_pending_order", { p_order_id: pOrderId }, "We could not cancel this order.");
  }

  async function advanceMerchantOrder(orderId, nextStatus) {
    const pOrderId = requireUuid(orderId, "order");
    if (typeof nextStatus !== "string" || !MERCHANT_STATUSES.has(nextStatus)) {
      throw new OrderServiceError("INVALID_INPUT", "Choose a valid next status for a merchant order.");
    }
    await callRpc("merchant_advance_order", {
      p_order_id: pOrderId,
      p_next_status: nextStatus
    }, "We could not update this order.");
  }

  return Object.freeze({ createFromCart, cancelPendingOrder, advanceMerchantOrder });
}
