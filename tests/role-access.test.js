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
    body: { classList: { toggle() {} } },
    getElementById(id) { return id === "app" ? host : null; },
    querySelector() { return null; }
  };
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
