const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const domain = require("../domain.js");

test("customer order flows through merchant, rider verification, and operations review", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  const values = new Map();
  const fields = new Map();
  const host = { innerHTML: "" };
  const fakeWindow = {
    UniveryDomain: domain,
    UNIVERY_IS_SAFE_CLOUDINARY_IMAGE_URL: () => false,
    UNIVERY_CONTEXT: { preview: true, roles: ["customer", "merchant", "rider", "admin", "influencer"] },
    addEventListener() {},
    clearTimeout() {},
    setTimeout() { return 1; },
    scrollTo() {}
  };
  const fakeDocument = {
    activeElement: null,
    documentElement: { dataset: {}, style: {} },
    body: { dataset: {}, classList: { toggle() {} } },
    getElementById(id) {
      if (id === "app") return host;
      if (!fields.has(id)) fields.set(id, { value: id === "payment-method" ? "Card · demo checkout" : "" });
      return fields.get(id);
    },
    querySelector() { return null; }
  };
  fakeWindow.document = fakeDocument;
  const localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); }
  };
  const context = {
    window: fakeWindow,
    document: fakeDocument,
    localStorage,
    location: { search: "", origin: "http://localhost", pathname: "/" },
    URLSearchParams,
    crypto: require("node:crypto").webcrypto,
    console
  };
  vm.runInNewContext(source, context, { filename: "app.js" });
  const app = fakeWindow.App;

  app.addToCart("p1");
  assert.match(host.innerHTML, /No real payment will be collected/);
  app.checkout();
  let order = JSON.parse(values.get("univery.mvp.v1")).orders[0];
  assert.equal(order.status, "PLACED");
  assert.equal(order.paymentStatus, "DEMO_PAID");

  app.setMode("merchant");
  app.advanceMerchant(order.id, "MERCHANT_ACCEPTED");
  app.advanceMerchant(order.id, "PREPARING");
  app.advanceMerchant(order.id, "READY_FOR_PICKUP");
  order = JSON.parse(values.get("univery.mvp.v1")).orders[0];
  assert.equal(order.status, "READY_FOR_PICKUP");

  app.setMode("rider");
  app.assignRider(order.id);
  order = JSON.parse(values.get("univery.mvp.v1")).orders[0];
  assert.equal(order.status, "RIDER_ASSIGNED");
  assert.match(order.pickupCode, /^\d{6}$/);
  fields.set("pickup-" + order.id, { value: order.pickupCode });
  app.verifyPickup(order.id);
  order = JSON.parse(values.get("univery.mvp.v1")).orders[0];
  assert.equal(order.status, "PICKED_UP");
  assert.equal(order.pickupUsed, true);

  app.openOrder(order.id);
  assert.match(host.innerHTML, new RegExp(order.deliveryCode));
  app.setMode("rider");
  app.setPage("deliveries");
  fields.set("delivery-" + order.id, { value: order.deliveryCode });
  app.verifyDelivery(order.id);
  order = JSON.parse(values.get("univery.mvp.v1")).orders[0];
  assert.equal(order.status, "COMPLETED");
  assert.equal(order.deliveryUsed, true);
  assert.ok(order.history.some((record) => record.status === "DELIVERED" && record.actor === "delivery-verification"));

  app.setMode("admin");
  app.setPage("orders");
  assert.match(host.innerHTML, new RegExp(order.id));
  assert.match(host.innerHTML, /Completed/);
});
test("app source parses",()=>{
 const source=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
 new vm.Script(source,{filename:"app.js"});
});
