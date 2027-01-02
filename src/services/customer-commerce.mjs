const ORDER_FIELDS = "id,business_id,campus_id,status,payment_status,subtotal_kobo,delivery_fee_kobo,service_fee_kobo,service_fee_vat_kobo,total_kobo,delivery_address_snapshot,customer_note,assigned_rider_id,payment_expires_at,created_at,updated_at,order_items(id,product_id,product_name,quantity,unit_price_kobo,line_total_kobo),order_events(id,from_status,to_status,from_payment_status,to_payment_status,created_at),merchant_businesses(name,public_address,latitude,longitude,location_accuracy_m)";
const TERMINAL_ORDER_STATUSES = ["delivered", "completed", "cancelled", "rejected"];

const ADDRESS_LIMITS = Object.freeze({ label: 80, line1: 300, line2: 300, instructions: 1000 });

export class CustomerCommerceError extends Error {
  constructor(message, code = "CUSTOMER_COMMERCE_ERROR", cause) {
    super(message, cause ? { cause } : undefined);
    this.name = "CustomerCommerceError";
    this.code = code;
  }
}

function requiredText(value, label, maxLength, minLength = 1) {
  if (typeof value !== "string") throw new CustomerCommerceError(`${label} is required.`, "INVALID_INPUT");
  const text = value.trim();
  if (text.length < minLength || text.length > maxLength) {
    throw new CustomerCommerceError(`${label} must be between ${minLength} and ${maxLength} characters.`, "INVALID_INPUT");
  }
  return text;
}

function optionalText(value, label, maxLength) {
  if (value == null || value === "") return null;
  return requiredText(value, label, maxLength);
}

function clientUserId(client, expectedUserId) {
  if (!client?.auth?.getUser) {
    throw new CustomerCommerceError("A signed-in Supabase session is required.", "AUTH_REQUIRED");
  }
  return client.auth.getUser().then(({ data, error }) => {
    if (error) throw new CustomerCommerceError("Could not verify your signed-in account.", "AUTH_REQUIRED", error);
    const actualUserId = data?.user?.id;
    if (!actualUserId) throw new CustomerCommerceError("Sign in before continuing.", "AUTH_REQUIRED");
    if (expectedUserId && actualUserId !== expectedUserId) {
      throw new CustomerCommerceError("The active account changed. Refresh and try again.", "AUTH_MISMATCH");
    }
    return actualUserId;
  });
}

function queryError(error, fallback) {
  return new CustomerCommerceError(error?.message || fallback, error?.code || "DATABASE_ERROR", error);
}

function requireId(value, label) {
  if (typeof value !== "string" || !value.trim() || value.length > 128) {
    throw new CustomerCommerceError(`${label} is invalid.`, "INVALID_INPUT");
  }
  return value.trim();
}

function validCoordinate(value, min, max, label) {
  if (value == null || value === "") throw new CustomerCommerceError(`${label} is required for a delivery pin.`, "INVALID_LOCATION");
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) throw new CustomerCommerceError(`${label} is invalid.`, "INVALID_LOCATION");
  return number;
}
function validAccuracy(value) {
  if (value == null || value === "") throw new CustomerCommerceError("Your GPS accuracy is required.", "LOCATION_ACCURACY");
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 100) throw new CustomerCommerceError("Your GPS accuracy must be 100 metres or better. Try capturing your pin outdoors.", "LOCATION_ACCURACY");
  return number;
}
function validCaptureTime(value) {
  const timestamp = typeof value === "string" ? new Date(value) : null;
  if (!timestamp || !Number.isFinite(timestamp.getTime())) throw new CustomerCommerceError("Capture your delivery pin again before saving.", "INVALID_LOCATION");
  return timestamp.toISOString();
}

function mapAddress(row) {
  return {
    id: row.id,
    campusId: row.campus_id,
    label: row.label,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2 || "",
    deliveryInstructions: row.delivery_instructions || "",
    latitude: row.latitude == null ? null : Number(row.latitude),
    longitude: row.longitude == null ? null : Number(row.longitude),
    locationAccuracyM: row.location_accuracy_m == null ? null : Number(row.location_accuracy_m),
    locationCapturedAt: row.location_captured_at || null,
    isDefault: row.is_default === true,
    createdAt: row.created_at
  };
}

/**
 * Customer-only address and cart operations. RLS is the access boundary;
 * this service additionally verifies the current Supabase user and never
 * accepts a caller-supplied owner id for writes.
 */
export function createCustomerCommerceService(client) {
  if (!client || typeof client.from !== "function") {
    throw new TypeError("A Supabase client is required.");
  }

  async function listAddresses({ userId, campusId } = {}) {
    const ownerId = await clientUserId(client, userId);
    const selectedCampusId = campusId ? requireId(campusId, "Campus") : null;
    let query = client.from("customer_addresses")
      .select("id,campus_id,label,address_line1,address_line2,delivery_instructions,latitude,longitude,location_accuracy_m,location_captured_at,is_default,created_at")
      .eq("customer_id", ownerId);
    if (selectedCampusId) query = query.eq("campus_id", selectedCampusId);
    const { data, error } = await query.order("is_default", { ascending: false }).order("created_at", { ascending: false });
    if (error) throw queryError(error, "Could not load your saved delivery locations.");
    return (data || []).map(mapAddress);
  }

  async function addAddress({ userId, campusId, label, addressLine1, addressLine2, deliveryInstructions, latitude, longitude, locationAccuracyM, locationCapturedAt } = {}) {
    const ownerId = await clientUserId(client, userId);
    const selectedCampusId = requireId(campusId, "Campus");
    const payload = {
      customer_id: ownerId,
      campus_id: selectedCampusId,
      label: requiredText(label, "Location name", ADDRESS_LIMITS.label, 2),
      address_line1: requiredText(addressLine1, "Address", ADDRESS_LIMITS.line1, 2),
      address_line2: optionalText(addressLine2, "Address details", ADDRESS_LIMITS.line2),
      delivery_instructions: optionalText(deliveryInstructions, "Delivery instructions", ADDRESS_LIMITS.instructions),
      latitude: validCoordinate(latitude, -90, 90, "Latitude"),
      longitude: validCoordinate(longitude, -180, 180, "Longitude"),
      location_accuracy_m: validAccuracy(locationAccuracyM),
      location_captured_at: validCaptureTime(locationCapturedAt),
      is_default: false
    };
    const { data, error } = await client.from("customer_addresses")
      .insert(payload)
      .select("id,campus_id,label,address_line1,address_line2,delivery_instructions,latitude,longitude,location_accuracy_m,location_captured_at,is_default,created_at")
      .single();
    if (error) throw queryError(error, "Could not save this delivery location.");
    return mapAddress(data);
  }

  async function updateAddress({ userId, campusId, addressId, label, addressLine1, addressLine2, deliveryInstructions, latitude, longitude, locationAccuracyM, locationCapturedAt } = {}) {
    const ownerId = await clientUserId(client, userId);
    const selectedCampusId = requireId(campusId, "Campus");
    const selectedAddressId = requireId(addressId, "Address");
    const payload = {
      label: requiredText(label, "Location name", ADDRESS_LIMITS.label, 2),
      address_line1: requiredText(addressLine1, "Address", ADDRESS_LIMITS.line1, 2),
      address_line2: optionalText(addressLine2, "Address details", ADDRESS_LIMITS.line2),
      delivery_instructions: optionalText(deliveryInstructions, "Delivery instructions", ADDRESS_LIMITS.instructions),
      latitude: validCoordinate(latitude, -90, 90, "Latitude"),
      longitude: validCoordinate(longitude, -180, 180, "Longitude"),
      location_accuracy_m: validAccuracy(locationAccuracyM),
      location_captured_at: validCaptureTime(locationCapturedAt)
    };
    const { data, error } = await client.from("customer_addresses")
      .update(payload)
      .eq("id", selectedAddressId)
      .eq("customer_id", ownerId)
      .eq("campus_id", selectedCampusId)
      .select("id,campus_id,label,address_line1,address_line2,delivery_instructions,latitude,longitude,location_accuracy_m,location_captured_at,is_default,created_at")
      .maybeSingle();
    if (error) throw queryError(error, "Could not update this delivery location.");
    if (!data) throw new CustomerCommerceError("This delivery location was not found for your account.", "NOT_FOUND");
    return mapAddress(data);
  }

  async function deleteAddress({ userId, campusId, addressId } = {}) {
    const ownerId = await clientUserId(client, userId);
    const selectedCampusId = requireId(campusId, "Campus");
    const selectedAddressId = requireId(addressId, "Address");
    const { data, error } = await client.from("customer_addresses")
      .delete()
      .eq("id", selectedAddressId)
      .eq("customer_id", ownerId)
      .eq("campus_id", selectedCampusId)
      .select("id")
      .maybeSingle();
    if (error) throw queryError(error, "Could not remove this delivery location.");
    if (!data) throw new CustomerCommerceError("This delivery location was not found for your account.", "NOT_FOUND");
    return data.id;
  }

  async function listCarts({ userId, businessIds = [] } = {}) {
    const ownerId = await clientUserId(client, userId);
    const allowedBusinessIds = [...new Set((businessIds || []).map((id) => requireId(id, "Store")))];
    if (!allowedBusinessIds.length) return [];
    const { data: cartRows, error: cartError } = await client.from("shopping_carts")
      .select("id,business_id,created_at,updated_at")
      .eq("customer_id", ownerId)
      .in("business_id", allowedBusinessIds)
      .order("updated_at", { ascending: false });
    if (cartError) throw queryError(cartError, "Could not load your bag.");
    const carts = cartRows || [];
    const itemsByCart = await Promise.all(carts.map(async (cart) => {
      const { data, error } = await client.from("shopping_cart_items")
        .select("id,cart_id,business_id,product_id,quantity,note,created_at,updated_at")
        .eq("cart_id", cart.id)
        .eq("business_id", cart.business_id)
        .order("created_at", { ascending: true });
      if (error) throw queryError(error, "Could not load items in your bag.");
      return [cart.id, (data || []).map((row) => ({
        id: row.id,
        cartId: row.cart_id,
        businessId: row.business_id,
        productId: row.product_id,
        quantity: row.quantity,
        note: row.note || ""
      }))];
    }));
    const itemsMap = new Map(itemsByCart);
    return carts.map((cart) => ({
      id: cart.id,
      businessId: cart.business_id,
      updatedAt: cart.updated_at,
      items: itemsMap.get(cart.id) || []
    }));
  }

  async function getOrCreateCart(ownerId, businessId) {
    let { data: cart, error } = await client.from("shopping_carts")
      .select("id,business_id")
      .eq("customer_id", ownerId)
      .eq("business_id", businessId)
      .maybeSingle();
    if (error) throw queryError(error, "Could not open your store bag.");
    if (cart) return cart;

    const inserted = await client.from("shopping_carts")
      .insert({ customer_id: ownerId, business_id: businessId })
      .select("id,business_id")
      .single();
    if (!inserted.error) return inserted.data;
    // A parallel add may have created this user's unique store cart first.
    if (inserted.error.code === "23505") {
      const retry = await client.from("shopping_carts")
        .select("id,business_id")
        .eq("customer_id", ownerId)
        .eq("business_id", businessId)
        .maybeSingle();
      if (!retry.error && retry.data) return retry.data;
    }
    throw queryError(inserted.error, "Could not open your store bag.");
  }

  async function addCartItem({ userId, businessId, productId, quantity = 1 } = {}) {
    const ownerId = await clientUserId(client, userId);
    const selectedBusinessId = requireId(businessId, "Store");
    const selectedProductId = requireId(productId, "Product");
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new CustomerCommerceError("Quantity must be between 1 and 99.", "INVALID_INPUT");
    }
    const cart = await getOrCreateCart(ownerId, selectedBusinessId);
    const { data: current, error: readError } = await client.from("shopping_cart_items")
      .select("id,quantity")
      .eq("cart_id", cart.id)
      .eq("business_id", selectedBusinessId)
      .eq("product_id", selectedProductId)
      .maybeSingle();
    if (readError) throw queryError(readError, "Could not check your current bag.");
    if (current) {
      const nextQuantity = current.quantity + quantity;
      if (nextQuantity > 99) throw new CustomerCommerceError("A product limit of 99 items per bag applies.", "QUANTITY_LIMIT");
      const { data, error } = await client.from("shopping_cart_items")
        .update({ quantity: nextQuantity })
        .eq("id", current.id)
        .select("id,quantity")
        .single();
      if (error) throw queryError(error, "Could not update the product quantity.");
      return { cartId: cart.id, itemId: data.id, quantity: data.quantity };
    }
    const { data, error } = await client.from("shopping_cart_items")
      .insert({ cart_id: cart.id, business_id: selectedBusinessId, product_id: selectedProductId, quantity })
      .select("id,quantity")
      .single();
    if (error?.code === "23505") {
      const retry = await client.from("shopping_cart_items")
        .select("id,quantity")
        .eq("cart_id", cart.id)
        .eq("business_id", selectedBusinessId)
        .eq("product_id", selectedProductId)
        .maybeSingle();
      if (!retry.error && retry.data) {
        const nextQuantity = retry.data.quantity + quantity;
        if (nextQuantity > 99) throw new CustomerCommerceError("A product limit of 99 items per bag applies.", "QUANTITY_LIMIT");
        const update = await client.from("shopping_cart_items")
          .update({ quantity: nextQuantity })
          .eq("id", retry.data.id)
          .select("id,quantity")
          .single();
        if (!update.error) return { cartId: cart.id, itemId: update.data.id, quantity: update.data.quantity };
      }
    }
    if (error) throw queryError(error, "This product may no longer be available.");
    return { cartId: cart.id, itemId: data.id, quantity: data.quantity };
  }

  async function setCartItemQuantity({ userId, cartId, itemId, quantity } = {}) {
    await clientUserId(client, userId);
    const selectedCartId = requireId(cartId, "Bag");
    const selectedItemId = requireId(itemId, "Bag item");
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
      throw new CustomerCommerceError("Quantity must be between 0 and 99.", "INVALID_INPUT");
    }
    let query = client.from("shopping_cart_items");
    if (quantity === 0) {
      const { data, error } = await query.delete()
        .eq("id", selectedItemId)
        .eq("cart_id", selectedCartId)
        .select("id")
        .maybeSingle();
      if (error) throw queryError(error, "Could not remove this product.");
      if (!data) throw new CustomerCommerceError("This bag item was not found.", "NOT_FOUND");
      return { removed: true, quantity: 0 };
    }
    const { data, error } = await query.update({ quantity })
      .eq("id", selectedItemId)
      .eq("cart_id", selectedCartId)
      .select("id,quantity")
      .maybeSingle();
    if (error) throw queryError(error, "Could not update this product quantity.");
    if (!data) throw new CustomerCommerceError("This bag item was not found.", "NOT_FOUND");
    return { removed: false, quantity: data.quantity };
  }

  async function listOrders({ userId, limit = 50, orderId = null } = {}) {
    const ownerId = await clientUserId(client, userId);
    const safeLimit = Number.isInteger(limit) ? Math.min(100, Math.max(1, limit)) : 50;
    let query = client.from("orders").select(ORDER_FIELDS).eq("customer_id", ownerId);
    if (orderId !== null) query = query.eq("id", requireId(orderId, "Order"));
    const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(safeLimit);
    if (error) throw queryError(error, "Could not load your orders.");
    let riderIdentities = [];
    if ((data || []).some((order) => order.assigned_rider_id)) {
      const identityResult = await client.rpc("get_my_order_rider_identities");
      if (!identityResult.error) riderIdentities = identityResult.data || [];
    }
    const identitiesByOrder = new Map(riderIdentities.map((identity) => [identity.order_id, identity]));
    return (data || []).map((order) => ({
      ...order,
      rider_public_identity: identitiesByOrder.get(order.id) || null
    }));
  }

  async function listOrderPage({ userId, scope = "history", page = 1, pageSize = 6 } = {}) {
    const ownerId = await clientUserId(client, userId);
    if (!["active", "history"].includes(scope) || !Number.isSafeInteger(page) || page < 1 ||
        !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 24 || !Number.isSafeInteger((page - 1) * pageSize)) {
      throw new CustomerCommerceError("Choose a valid order page.", "INVALID_INPUT");
    }
    async function fetchPage(selectedPage) {
      let query = client.from("orders").select(ORDER_FIELDS, { count: "exact" }).eq("customer_id", ownerId);
      query = scope === "history" ? query.in("status", TERMINAL_ORDER_STATUSES) : query.not("status", "in", "(" + TERMINAL_ORDER_STATUSES.join(",") + ")");
      const offset = (selectedPage - 1) * pageSize;
      return query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + pageSize - 1);
    }
    let selectedPage = page;
    let result = await fetchPage(selectedPage);
    // PostgREST may return 416/PGRST103 when rows disappear from a requested page.
    if (result.error && ["PGRST103"].includes(result.error.code) && page > 1) {
      selectedPage = 1; result = await fetchPage(1);
    }
    if (result.error) throw queryError(result.error, "Could not load this order page.");
    if (!Number.isSafeInteger(result.count) || result.count < 0) throw new CustomerCommerceError("Order totals are temporarily unavailable. Please retry.", "ORDER_COUNT_UNAVAILABLE");
    const total = result.count;
    const lastPage = Math.max(1, Math.ceil(total / pageSize));
    if (selectedPage > lastPage) {
      selectedPage = lastPage;
      result = await fetchPage(selectedPage);
      if (result.error) throw queryError(result.error, "Could not load this order page.");
    }
    let identities = [];
    if ((result.data || []).some(order => order.assigned_rider_id)) {
      const identityResult = await client.rpc("get_my_order_rider_identities");
      if (!identityResult.error) identities = identityResult.data || [];
    }
    const byOrder = new Map(identities.map(identity => [identity.order_id, identity]));
    return { orders: (result.data || []).map(order => ({ ...order, rider_public_identity: byOrder.get(order.id) || null })), total: result.count ?? total, page: selectedPage, pageSize };
  }

  async function requestRefund({ userId, orderId, reason } = {}) {
    await clientUserId(client, userId);
    const selectedOrderId = requireId(orderId, "Order");
    const requestReason = requiredText(reason, "Refund reason", 1000, 5);
    const { data, error } = await client.rpc("customer_request_refund", { p_order_id: selectedOrderId, p_reason: requestReason });
    if (error) throw queryError(error, "Could not submit your refund request.");
    if (typeof data !== "string" || !data) throw new CustomerCommerceError("Refund request was not created.", "REFUND_CREATE_FAILED");
    return data;
  }

  async function listMyRefundRequests({ userId } = {}) {
    await clientUserId(client, userId);
    const { data, error } = await client.rpc("get_my_refund_requests");
    if (error) throw queryError(error, "Could not load refund updates.");
    return data || [];
  }

  async function createOrderFromCart({ userId, cartId, addressId, customerNote = null } = {}) {
    const ownerId = await clientUserId(client, userId);
    const selectedCartId = requireId(cartId, "Bag");
    const selectedAddressId = requireId(addressId, "Delivery location");
    const note = optionalText(customerNote, "Order note", 1000);
    const { data: orderId, error: createError } = await client.rpc("create_order_from_cart", {
      p_cart_id: selectedCartId,
      p_address_id: selectedAddressId,
      p_customer_note: note
    });
    if (createError) throw queryError(createError, "Could not place this order.");
    if (typeof orderId !== "string" || !orderId) {
      throw new CustomerCommerceError("The order was not created. Please try again.", "ORDER_CREATE_FAILED");
    }
    const { data, error } = await client.from("orders")
      .select("id,customer_id,business_id,campus_id,status,payment_status,subtotal_kobo,delivery_fee_kobo,service_fee_kobo,service_fee_vat_kobo,total_kobo,payment_expires_at,created_at")
      .eq("id", orderId)
      .eq("customer_id", ownerId)
      .single();
    if (error) throw queryError(error, "Your order was created, but its details could not be loaded.");
    return data;
  }

  async function quoteDelivery({ userId, cartId, addressId } = {}) {
    await clientUserId(client, userId);
    const selectedCartId = requireId(cartId, "Bag");
    const selectedAddressId = requireId(addressId, "Delivery location");
    const { data, error } = await client.rpc("quote_delivery_for_cart", { p_cart_id: selectedCartId, p_address_id: selectedAddressId });
    if (error) throw queryError(error, "Could not calculate delivery for this location.");
    const fee = data?.delivery_fee_kobo;
    // Postgres bigint may arrive as decimal text. Never coerce null, blanks
    // or booleans into an apparently free delivery.
    const amount = typeof fee === "string" && /^\d+$/.test(fee) ? Number(fee) : fee;
    if (data?.eligible !== true || !Number.isSafeInteger(amount) || amount < 0) {
      throw new CustomerCommerceError("Delivery is not available at this location yet.", "DELIVERY_UNAVAILABLE");
    }
    return data;
  }

return Object.freeze({ listAddresses, addAddress, updateAddress, deleteAddress, listCarts, quoteDelivery, addCartItem, setCartItemQuantity, createOrderFromCart, listOrders, listOrderPage, listMyRefundRequests, requestRefund });
}
