import test from "node:test";
import assert from "node:assert/strict";
import { createCustomerCommerceService, CustomerCommerceError } from "../src/services/customer-commerce.mjs";

const validPin = { latitude: 4.9, longitude: 6.93, locationAccuracyM: 15, locationCapturedAt: "2026-12-06T10:00:00.000Z" };

function fakeClient({ userId = "user-1" } = {}) {
  const rows = { customer_addresses: [], shopping_carts: [], shopping_cart_items: [] };
  const writes = [];
  let sequence = 0;
  function matches(row, filters) {
    return filters.every(([kind, key, value]) => kind === "eq" ? row[key] === value : value.includes(row[key]));
  }
  const client = {
    auth: { async getUser() { return { data: { user: userId ? { id: userId } : null }, error: null }; } },
    from(table) {
      const state = { action: "select", filters: [], payload: null, single: false, selected: null };
      const query = {
        select(fields) { state.selected = fields; return query; },
        eq(key, value) { state.filters.push(["eq", key, value]); return query; },
        in(key, value) { state.filters.push(["in", key, value]); return query; },
        order() { return query; },
        insert(payload) { state.action = "insert"; state.payload = payload; writes.push({ table, action: "insert", payload }); return query; },
        update(payload) { state.action = "update"; state.payload = payload; writes.push({ table, action: "update", payload }); return query; },
        delete() { state.action = "delete"; writes.push({ table, action: "delete" }); return query; },
        single() { state.single = true; return query.run(); },
        maybeSingle() { state.single = true; return query.run(); },
        async run() {
          const tableRows = rows[table];
          if (!tableRows) return { data: null, error: { message: `Unknown table ${table}` } };
          if (state.action === "insert") {
            const inserted = Object.assign({ id: `row-${++sequence}`, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }, state.payload);
            tableRows.push(inserted);
            return { data: state.single ? inserted : [inserted], error: null };
          }
          if (state.action === "update") {
            const updated = [];
            for (const row of tableRows) if (matches(row, state.filters)) { Object.assign(row, state.payload); updated.push(row); }
            return { data: state.single ? (updated[0] || null) : updated, error: null };
          }
          if (state.action === "delete") {
            const removed = tableRows.filter((row) => matches(row, state.filters));
            rows[table] = tableRows.filter((row) => !matches(row, state.filters));
            return { data: state.single ? (removed[0] || null) : removed, error: null };
          }
          const found = tableRows.filter((row) => matches(row, state.filters));
          return { data: state.single ? (found[0] || null) : found, error: null };
        },
        then(resolve, reject) { return query.run().then(resolve, reject); }
      };
      return query;
    }
  };
  return { client, rows, writes };
}

test("address writes derive ownership from the verified session and validate campus details", async () => {
  const { client, rows, writes } = fakeClient();
  const service = createCustomerCommerceService(client);
  const address = await service.addAddress({
    userId: "user-1", campusId: "campus-1", label: "My hostel", addressLine1: "Block C, Room 14",
    addressLine2: "Near the library", deliveryInstructions: "Call at the gate", ...validPin
  });
  assert.equal(address.label, "My hostel");
  assert.equal(address.addressLine1, "Block C, Room 14");
  assert.equal(rows.customer_addresses[0].customer_id, "user-1");
  assert.equal(rows.customer_addresses[0].campus_id, "campus-1");
  assert.equal(rows.customer_addresses[0].is_default, false);
  assert.equal(writes[0].payload.user_id, undefined);
});

test("address mutations reject a changed account and malformed fields before writes", async () => {
  const { client, writes } = fakeClient();
  const service = createCustomerCommerceService(client);
  await assert.rejects(service.addAddress({ userId: "other-user", campusId: "campus-1", label: "Home", addressLine1: "Block A" }),
    (error) => error instanceof CustomerCommerceError && error.code === "AUTH_MISMATCH");
  await assert.rejects(service.addAddress({ userId: "user-1", campusId: "campus-1", label: "x", addressLine1: "Block A" }),
    (error) => error instanceof CustomerCommerceError && error.code === "INVALID_INPUT");
  assert.deepEqual(writes, []);
});

test("address listing and deletion are scoped to current account and campus", async () => {
  const { client, rows } = fakeClient();
  const service = createCustomerCommerceService(client);
  const first = await service.addAddress({ userId: "user-1", campusId: "campus-1", label: "Hostel", addressLine1: "Block A", ...validPin });
  await service.addAddress({ userId: "user-1", campusId: "campus-2", label: "Home", addressLine1: "Block B", ...validPin });
  assert.deepEqual((await service.listAddresses({ userId: "user-1", campusId: "campus-1" })).map((item) => item.id), [first.id]);
  await service.deleteAddress({ userId: "user-1", campusId: "campus-1", addressId: first.id });
  assert.equal(rows.customer_addresses.length, 1);
  assert.equal(rows.customer_addresses[0].campus_id, "campus-2");
});

test("address updates can change only the selected owner and campus record", async () => {
  const { client, rows } = fakeClient();
  const service = createCustomerCommerceService(client);
  const address = await service.addAddress({ userId: "user-1", campusId: "campus-1", label: "Hostel", addressLine1: "Block A", ...validPin });
  const updated = await service.updateAddress({ userId: "user-1", campusId: "campus-1", addressId: address.id, label: "New hostel", addressLine1: "Block B", ...validPin });
  assert.equal(updated.label, "New hostel");
  assert.equal(rows.customer_addresses[0].address_line1, "Block B");
  await assert.rejects(service.updateAddress({ userId: "user-1", campusId: "campus-2", addressId: address.id, label: "Other", addressLine1: "Block C", ...validPin }),
    (error) => error instanceof CustomerCommerceError && error.code === "NOT_FOUND");
});

test("cart persistence creates an owned store bag and updates or removes only the selected item", async () => {
  const { client, rows } = fakeClient();
  const service = createCustomerCommerceService(client);
  const first = await service.addCartItem({ userId: "user-1", businessId: "store-1", productId: "product-1" });
  assert.equal(rows.shopping_carts[0].customer_id, "user-1");
  assert.equal(rows.shopping_cart_items[0].quantity, 1);
  await service.addCartItem({ userId: "user-1", businessId: "store-1", productId: "product-1", quantity: 2 });
  assert.equal(rows.shopping_cart_items[0].quantity, 3);
  const carts = await service.listCarts({ userId: "user-1", businessIds: ["store-1"] });
  assert.equal(carts[0].id, first.cartId);
  assert.deepEqual(carts[0].items.map((item) => [item.productId, item.quantity]), [["product-1", 3]]);
  await service.setCartItemQuantity({ userId: "user-1", cartId: first.cartId, itemId: first.itemId, quantity: 4 });
  assert.equal(rows.shopping_cart_items[0].quantity, 4);
  await service.setCartItemQuantity({ userId: "user-1", cartId: first.cartId, itemId: first.itemId, quantity: 0 });
  assert.equal(rows.shopping_cart_items.length, 0);
});

test("cart service rejects invalid product quantities and avoids querying other stores", async () => {
  const { client, rows } = fakeClient();
  const service = createCustomerCommerceService(client);
  assert.deepEqual(await service.listCarts({ userId: "user-1", businessIds: [] }), []);
  await assert.rejects(service.addCartItem({ userId: "user-1", businessId: "store-1", productId: "product-1", quantity: 100 }),
    (error) => error instanceof CustomerCommerceError && error.code === "INVALID_INPUT");
  assert.deepEqual(rows.shopping_carts, []);
});

test("only explicit nonnegative whole kobo can enable delivery", async () => {
  const { client } = fakeClient();
  const service = createCustomerCommerceService(client);
  const quote = () => service.quoteDelivery({userId:"user-1", cartId:"bag", addressId:"location"});
  for (const fee of [undefined,null,false,true,-1,"-1","", " ",1.3,1e20,"0x12","1e2",0,"0",12500,"12500"]) {
    client.rpc = async () => ({data:{eligible:true,delivery_fee_kobo:fee}});
    if ([0,"0",12500,"12500"].includes(fee)) assert.equal((await quote()).delivery_fee_kobo,fee);
    else await assert.rejects(quote(), {code:"DELIVERY_UNAVAILABLE"});
  }
});
