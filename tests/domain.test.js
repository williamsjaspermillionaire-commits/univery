const test = require("node:test");
const assert = require("node:assert/strict");
const domain = require("../domain.js");

const now = Date.parse("2026-11-28T10:00:00.000Z");

function makeOrder(status = "READY_FOR_PICKUP") {
  return {
    id: "UNI-02401",
    status,
    merchantId: "m1",
    riderId: null,
    pickupRiderId: null,
    pickupCode: "",
    pickupExpiresAt: null,
    pickupUsed: false,
    deliveryCode: "654321",
    deliveryExpiresAt: new Date(now + 60 * 60 * 1000).toISOString(),
    deliveryUsed: false,
    history: [{ status: "PLACED", at: new Date(now - 1000).toISOString(), actor: "customer-demo" }]
  };
}

test("applies the ₦50 VAT-inclusive service fee below ₦10,000", () => {
  const result = domain.calculateTotals(
    [{ productId: "p1", qty: 2 }],
    [{ id: "p1", merchant: "m1", price: 3800 }],
    [{ id: "m1", fee: 350 }]
  );
  assert.deepEqual(result, { subtotal: 7600, delivery: 350, service: 50, serviceVat: 3.49, total: 8000 });
});

test("applies the ₦100 VAT-inclusive service fee at and above ₦10,000", () => {
  const result = domain.calculateTotals(
    [{ productId: "p1", qty: 1 }],
    [{ id: "p1", merchant: "m1", price: 10000 }],
    [{ id: "m1", fee: 0 }]
  );
  assert.equal(result.service, 100);
  assert.equal(result.serviceVat, 6.98);
  assert.equal(result.total, 10100);
});

test("rejects mixed merchant carts and malformed quantities", () => {
  const catalog = [
    { id: "p1", merchant: "m1", price: 1000 },
    { id: "p2", merchant: "m2", price: 1500 }
  ];
  assert.throws(
    () => domain.calculateTotals([{ productId: "p1", qty: 1 }, { productId: "p2", qty: 1 }], catalog, []),
    /one merchant/
  );
  assert.throws(() => domain.calculateTotals([{ productId: "p1", qty: 0 }], catalog, []), /quantity/);
});

test("permits only configured order status transitions and records the actor", () => {
  const order = makeOrder("PLACED");
  domain.transition(order, "MERCHANT_ACCEPTED", "merchant-17", now);
  assert.equal(order.status, "MERCHANT_ACCEPTED");
  assert.deepEqual(order.history.at(-1), {
    status: "MERCHANT_ACCEPTED",
    at: new Date(now).toISOString(),
    actor: "merchant-17"
  });
  assert.throws(() => domain.transition(order, "COMPLETED", "customer", now), /isn’t allowed/);
});

test("assigns one eligible rider and blocks a second active delivery", () => {
  const first = makeOrder();
  const second = Object.assign(makeOrder(), { id: "UNI-02402" });
  domain.assignRider([first, second], first.id, "rider-1", now, "111222", now + 8 * 60 * 1000);
  assert.equal(first.status, "RIDER_ASSIGNED");
  assert.equal(first.pickupRiderId, "rider-1");
  assert.throws(
    () => domain.assignRider([first, second], second.id, "rider-1", now, "333444", now + 8 * 60 * 1000),
    /active delivery/
  );
});

test("pickup verification checks rider, code, expiry, and single use", () => {
  const order = makeOrder();
  domain.assignRider([order], order.id, "rider-1", now, "123456", now + 8 * 60 * 1000);
  assert.throws(
    () => domain.verifyPickup(order, { riderId: "rider-2", code: "123456", at: now + 1000 }),
    /not assigned/
  );
  assert.throws(
    () => domain.verifyPickup(order, { riderId: "rider-1", code: "000000", at: now + 1000 }),
    /didn’t match/
  );
  assert.equal(order.status, "RIDER_ASSIGNED");
  domain.verifyPickup(order, { riderId: "rider-1", code: "123456", at: now + 1000 });
  assert.equal(order.status, "PICKED_UP");
  assert.equal(order.pickupUsed, true);
  assert.throws(
    () => domain.verifyPickup(order, { riderId: "rider-1", code: "123456", at: now + 2000 }),
    /not ready for pickup/
  );
});

test("rejects an expired pickup code without advancing the order", () => {
  const order = makeOrder();
  domain.assignRider([order], order.id, "rider-1", now, "321654", now + 1000);
  assert.throws(
    () => domain.verifyPickup(order, { riderId: "rider-1", code: "321654", at: now + 1000 }),
    /expired/
  );
  assert.equal(order.status, "RIDER_ASSIGNED");
  assert.equal(order.pickupUsed, false);
});

test("delivery verification completes only after the assigned rider enters the live code", () => {
  const order = makeOrder("PICKED_UP");
  order.riderId = "rider-1";
  assert.throws(
    () => domain.verifyDelivery(order, { riderId: "rider-2", code: "654321", at: now + 1000 }),
    /not assigned/
  );
  assert.throws(
    () => domain.verifyDelivery(order, { riderId: "rider-1", code: "000000", at: now + 1000 }),
    /didn’t match/
  );
  domain.verifyDelivery(order, { riderId: "rider-1", code: "654321", at: now + 1000 });
  assert.equal(order.status, "COMPLETED");
  assert.equal(order.deliveryUsed, true);
  assert.deepEqual(order.history.slice(-4).map((record) => record.status), ["IN_TRANSIT", "ARRIVING", "DELIVERED", "COMPLETED"]);
  assert.throws(
    () => domain.verifyDelivery(order, { riderId: "rider-1", code: "654321", at: now + 2000 }),
    /not ready for delivery/
  );
});

test("rejects delivery codes after their expiry", () => {
  const order = makeOrder("ARRIVING");
  order.riderId = "rider-1";
  assert.throws(
    () => domain.verifyDelivery(order, { riderId: "rider-1", code: "654321", at: now + 60 * 60 * 1000 }),
    /expired/
  );
  assert.equal(order.status, "ARRIVING");
  assert.equal(order.deliveryUsed, false);
});
