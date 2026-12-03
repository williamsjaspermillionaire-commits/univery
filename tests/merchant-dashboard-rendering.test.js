const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");

test("live partner rendering receives the active mode and page from the application router", () => {
  const source = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const values = new Map();
  const host = { innerHTML: "" };
  const calls = [];
  const listeners = new Map();
  const historyEntries = [];
  const fakeWindow = {
    UniveryDomain: require("../domain.js"),
    UNIVERY_CONTEXT: {
      preview: false,
      user: { id: "merchant-user" },
      roles: ["customer", "merchant"],
      campusLabel: "Test campus"
    },
    UNIVERY_PARTNER_WORKSPACE: {
      render(mode, page) {
        calls.push([mode, page]);
        return '<main>live partner page: ' + mode + "/" + page + "</main>";
      }
    },
    addEventListener(name, callback) { listeners.set(name, callback); },
    clearTimeout() {},
    setTimeout() { return 1; },
    scrollTo() {},
    history: {
      state: null,
      replaceState(state) { this.state = state; },
      pushState(state) { this.state = state; historyEntries.push(state); }
    }
  };
  const fakeDocument = {
    activeElement: null,
    documentElement: { dataset: {}, style: {} },
    body: { dataset: {}, classList: { toggle() {} } },
    getElementById(id) { return id === "app" ? host : null; },
    querySelector() { return null; }
  };
  fakeWindow.document = fakeDocument;
  fakeWindow.location = { search: "", origin: "http://localhost", pathname: "/" };
  const context = {
    window: fakeWindow,
    document: fakeDocument,
    localStorage: {
      getItem(key) { return values.get(key) || null; },
      setItem(key, value) { values.set(key, String(value)); }
    },
    location: { search: "", origin: "http://localhost", pathname: "/" },
    URLSearchParams,
    crypto: require("node:crypto").webcrypto,
    console
  };

  vm.runInNewContext(source, context, { filename: "app.js" });
  const app = fakeWindow.App;
  app.setMode("merchant");
  assert.equal(host.innerHTML.includes("live partner page: merchant/overview"), true);
  for (const destination of ["orders", "products", "store"]) {
    app.setPage(destination);
    assert.equal(host.innerHTML.includes("live partner page: merchant/" + destination), true);
  }
  assert.deepEqual(calls.slice(0, 4), [
    ["merchant", "overview"],
    ["merchant", "orders"],
    ["merchant", "products"],
    ["merchant", "store"]
  ]);
  assert.equal(historyEntries.length, 4);
  listeners.get("popstate")({ state: historyEntries[2] });
  assert.equal(host.innerHTML.includes("live partner page: merchant/products"), true);
});

test("merchant workspace shows dashboards during storefront review without implying stock access", () => {
  const workspace = fs.readFileSync(path.join(root, "src", "partner-workspaces.js"), "utf8");
  const catalogMigration = fs.readFileSync(
    path.join(root, "supabase", "migrations", "20261128140247_merchant_catalog_carts_orders.sql"),
    "utf8"
  );
  const approvalMigration = fs.readFileSync(
    path.join(root, "supabase", "migrations", "20261129190000_create_merchant_store_on_approval.sql"),
    "utf8"
  );

  assert.match(workspace, /function render\(mode,page\)/);
  assert.match(workspace, /Storefront review:/);
  assert.match(workspace, /stock details available after storefront approval/);
  assert.match(workspace, /Your merchant application is approved, but no business record is available/);
  assert.match(workspace, /Gross revenue/);
  assert.match(workspace, /Recent orders/);
  assert.match(workspace, /if\(state\.business\.status!=="approved"\)\{alert\("Store availability can be changed after storefront approval\."\)/);
  assert.match(approvalMigration, /v_application\.role='merchant'/);
  assert.match(approvalMigration, /'pending_review',false,0/);
  assert.match(catalogMigration, /create policy products_owner_read[\s\S]*?b\.owner_id = \(select auth\.uid\(\)\)[\s\S]*?has_approved_role\('merchant'::public\.univery_role\)/);
  assert.match(catalogMigration, /create policy orders_merchant_read[\s\S]*?payment_status in \('paid', 'refunded'\)[\s\S]*?b\.owner_id = \(select auth\.uid\(\)\)/);
  assert.match(catalogMigration, /create policy product_inventory_owner_read[\s\S]*?b\.id = product_inventory\.business_id[\s\S]*?b\.owner_id = \(select auth\.uid\(\)\)/);
});
