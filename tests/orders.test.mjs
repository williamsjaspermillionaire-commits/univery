import test from "node:test";
import assert from "node:assert/strict";
import { createOrderService, OrderServiceError } from "../src/services/orders.mjs";

const cartId = "11111111-1111-4111-8111-111111111111";
const addressId = "22222222-2222-4222-8222-222222222222";
const orderId = "33333333-3333-4333-8333-333333333333";
const userId = "44444444-4444-4444-8444-444444444444";

function fakeClient({ user = { id: userId }, authError = null, rpcResult = { data: orderId, error: null } } = {}) {
  const calls = [];
  return {
    calls,
    client: {
      auth: {
        async getUser() {
          calls.push({ type: "auth.getUser" });
          return { data: { user }, error: authError };
        }
      },
      async rpc(name, parameters) {
        calls.push({ type: "rpc", name, parameters });
        return typeof rpcResult === "function" ? rpcResult(name, parameters) : rpcResult;
      }
    }
  };
}

test("creates an order only through the authenticated RPC and never sends a client user id", async () => {
  const { client, calls } = fakeClient();
  const service = createOrderService(client);
  const result = await service.createFromCart({ cartId, addressId, customerNote: "  Ring the bell  " });

  assert.equal(result, orderId);
  assert.deepEqual(calls, [
    { type: "auth.getUser" },
    {
      type: "rpc",
      name: "create_order_from_cart",
      parameters: { p_cart_id: cartId, p_address_id: addressId, p_customer_note: "Ring the bell" }
    }
  ]);
  assert.equal("user_id" in calls[1].parameters, false);
  assert.equal("customer_id" in calls[1].parameters, false);
});

test("normalizes an empty note to null and returns only the order reference", async () => {
  const { client, calls } = fakeClient();
  const orderRef = await createOrderService(client).createFromCart({ cartId, addressId, customerNote: "  " });
  assert.equal(orderRef, orderId);
  assert.equal(calls[1].parameters.p_customer_note, null);
});

test("validates IDs and notes before any authenticated request", async () => {
  const { client, calls } = fakeClient();
  const service = createOrderService(client);
  await assert.rejects(service.createFromCart({ cartId: "not-a-uuid", addressId }), { code: "INVALID_INPUT" });
  await assert.rejects(service.createFromCart({ cartId, addressId, customerNote: "x".repeat(1001) }), { code: "INVALID_INPUT" });
  await assert.rejects(service.cancelPendingOrder("bad-order-id"), { code: "INVALID_INPUT" });
  assert.deepEqual(calls, []);
});

test("blocks RPC calls when Supabase has no signed-in user", async () => {
  const { client, calls } = fakeClient({ user: null });
  await assert.rejects(
    createOrderService(client).createFromCart({ cartId, addressId }),
    (error) => error instanceof OrderServiceError && error.code === "AUTH_REQUIRED"
  );
  assert.equal(calls.some((call) => call.type === "rpc"), false);
});

test("maps expected backend failures to stable user-facing error codes", async () => {
  const { client } = fakeClient({ rpcResult: { data: null, error: { message: "Choose a delivery address in this business campus" } } });
  await assert.rejects(
    createOrderService(client).createFromCart({ cartId, addressId }),
    (error) => error instanceof OrderServiceError && error.code === "ADDRESS_INVALID" && /saved delivery address/.test(error.message)
  );
});

test("maps delivery pin and zone blockers to actionable checkout guidance", async () => {
  const cases = [
    ["The store needs a precise GPS pin (100 metres accuracy or better) before delivery can be quoted.", "STORE_LOCATION_REQUIRED", /shop’s delivery location/],
    ["Save your delivery address with a precise GPS pin (100 metres accuracy or better).", "CUSTOMER_LOCATION_REQUIRED", /more accurate GPS pin/],
    ["Delivery is not available between this store and address. An active UNIVERY delivery zone must cover both pins.", "OUTSIDE_DELIVERY_ZONE", /not available between this shop/],
    ["A delivery pin is outside valid geographic coordinates.", "INVALID_LOCATION", /saved delivery location is invalid/]
  ];
  for (const [message, code, copy] of cases) {
    const { client } = fakeClient({ rpcResult: { data: null, error: { message } } });
    await assert.rejects(
      createOrderService(client).createFromCart({ cartId, addressId }),
      (error) => error instanceof OrderServiceError && error.code === code && copy.test(error.message)
    );
  }
});

test("does not expose unknown Postgres error text to the caller", async () => {
  const { client } = fakeClient({ rpcResult: { data: null, error: { message: "relation private.secrets does not exist" } } });
  await assert.rejects(
    createOrderService(client).createFromCart({ cartId, addressId }),
    (error) => error.code === "REQUEST_FAILED" && !error.message.includes("private.secrets")
  );
});

test("cancels and advances orders through their guarded RPCs only", async () => {
  const { client, calls } = fakeClient({ rpcResult: { data: null, error: null } });
  const service = createOrderService(client);
  await service.cancelPendingOrder(orderId);
  await service.advanceMerchantOrder(orderId, "merchant_accepted");
  assert.deepEqual(calls.filter((call) => call.type === "rpc").map(({ name, parameters }) => [name, parameters]), [
    ["cancel_pending_order", { p_order_id: orderId }],
    ["merchant_advance_order", { p_order_id: orderId, p_next_status: "merchant_accepted" }]
  ]);
});

test("rejects merchant status names outside the supported next-state set", async () => {
  const { client, calls } = fakeClient();
  await assert.rejects(
    createOrderService(client).advanceMerchantOrder(orderId, "completed"),
    { code: "INVALID_INPUT" }
  );
  assert.equal(calls.some((call) => call.type === "rpc"), false);
});

test("rejects malformed server order references without treating them as payment success", async () => {
  const { client } = fakeClient({ rpcResult: { data: "order-created", error: null } });
  await assert.rejects(
    createOrderService(client).createFromCart({ cartId, addressId }),
    { code: "INVALID_RESPONSE" }
  );
});
