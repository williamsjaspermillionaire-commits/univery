const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const domain = require("../domain.js");

function loadApp(roles) {
  const source = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  const values = new Map();
  const host = { innerHTML: "" };
  const fakeWindow = {
    UniveryDomain: domain,
    UNIVERY_CONTEXT: {
      preview: false,
      roles,
      campusLabel: "University of Port Harcourt · Choba",
      user: { id: "user-test-1", email: "student@example.test" },
      profile: { full_name: "Test Student" },
      applications: []
    },
    addEventListener() {},
    clearTimeout() {},
    setTimeout() { return 1; },
    scrollTo() {}
  };
  const fakeDocument = {
    activeElement: null,
    documentElement: { dataset: {}, style: {} },
    body: { dataset: {}, classList: { toggle() {} } },
    getElementById(id) { return id === "app" ? host : null; },
    querySelector() { return null; }
  };
  fakeWindow.document = fakeDocument;
  const localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); }
  };
  vm.runInNewContext(source, {
    window: fakeWindow,
    document: fakeDocument,
    localStorage,
    location: { search: "", origin: "http://localhost", pathname: "/" },
    URLSearchParams,
    crypto: require("node:crypto").webcrypto,
    console
  }, { filename: "app.js" });
  return { app: fakeWindow.App, host, values };
}

test("authenticated users cannot switch into roles that are not approved", () => {
  const { app, host, values } = loadApp(["customer"]);
  assert.match(host.innerHTML, /Customer mode/);
  assert.doesNotMatch(host.innerHTML, /Merchant mode|Rider mode|Operations mode|Ambassador mode/);

  app.setMode("admin");

  const saved = JSON.parse(values.get("univery.mvp.v1.account.user-test-1"));
  assert.equal(saved.mode, "customer");
  assert.match(host.innerHTML, /This mode is not approved for your account/);
});

test("approved roles are available and saved under the signed-in account", () => {
  const { app, host, values } = loadApp(["customer", "merchant"]);
  assert.match(host.innerHTML, /Customer mode/);
  assert.match(host.innerHTML, /Merchant mode/);
  assert.doesNotMatch(host.innerHTML, /Operations mode|Rider mode|Ambassador mode/);

  app.setMode("merchant");

  const saved = JSON.parse(values.get("univery.mvp.v1.account.user-test-1"));
  assert.equal(saved.mode, "merchant");
  assert.match(host.innerHTML, /Overview/);
});

test("administrator access is separate from ordinary role switching", () => {
  const { app, host } = loadApp(["customer", "admin"]);
  assert.match(host.innerHTML, /Customer mode/);
  assert.doesNotMatch(host.innerHTML, /Operations mode|ADMIN CONSOLE/);

  app.setMode("admin");
  assert.match(host.innerHTML, /This mode is not approved for your account/);

  app.openAdminConsole();
  assert.match(host.innerHTML, /ADMIN CONSOLE/);
  assert.match(host.innerHTML, /Operations tools are not connected yet/);
  assert.doesNotMatch(host.innerHTML, /LOCAL DEMO DATA|Order value/);

  app.exitAdminConsole();
  assert.match(host.innerHTML, /Customer mode/);
  assert.doesNotMatch(host.innerHTML, /ADMIN CONSOLE/);
});

test("an ordinary account cannot open the administrator console", () => {
  const { app, host } = loadApp(["customer"]);
  app.openAdminConsole();
  assert.match(host.innerHTML, /Administrator access is required/);
  assert.doesNotMatch(host.innerHTML, /ADMIN CONSOLE|Operations tools are not connected yet/);
});

test("authenticated customer pages hide preview commerce and block local order creation", () => {
  const { app, host, values } = loadApp(["customer"]);

  assert.match(host.innerHTML, /Welcome to UNIVERY/);
  assert.match(host.innerHTML, /We could not load stores/);
  assert.doesNotMatch(host.innerHTML, /The Trench Kitchen|Jollof rice|LOCAL PREVIEW|demo order/i);

  app.addToCart("p1");
  app.checkout();
  const saved = JSON.parse(values.get("univery.mvp.v1.account.user-test-1"));
  assert.deepEqual(saved.cart, []);
  assert.deepEqual(saved.orders, []);
  assert.match(host.innerHTML, /Choose a store checkout button to pay for that bag/);
});
