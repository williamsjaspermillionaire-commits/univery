const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.join(__dirname, "..", "src", "partner-workspaces.js"),
  "utf8"
);

test("merchant workspace waits for identity, loads lazily, then rerenders with the session", async () => {
  const { MERCHANT_OPERATING_DAYS, buildMerchantOperatingHours } = await import("../src/services/merchant-onboarding.mjs");
  const queriedTables = [];
  let workspace;
  let rendered = "";
  const client = {
    from(table) {
      queriedTables.push(table);
      const query = {
        select() { return this; },
        eq() { return this; },
        order() { return this; },
        limit() { return this; },
        then(resolve, reject) {
          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        }
      };
      return query;
    },
    channel() {
      return { on() { return this; }, subscribe() { return this; } };
    },
    removeChannel() {}
  };
  const window = {
    UNIVERY_SUPABASE: client,
    UNIVERY_CONTEXT: null,
    App: {
      isRiderLocationSharing: () => false,
      refreshPartnerWorkspace() {
        rendered = workspace.render("merchant", "overview");
      }
    },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval
  };
  const document = { getElementById: () => null };

  vm.runInNewContext(source.replace(/^import .*;\r?\n/gm, ""), {
    window, document, console, crypto: require("node:crypto").webcrypto,
    MERCHANT_OPERATING_DAYS, buildMerchantOperatingHours
  }, { filename: "partner-workspaces.js" });
  workspace = window.UNIVERY_PARTNER_WORKSPACE;

  assert.equal(queriedTables.length, 0);
  assert.equal(workspace.render("merchant", "overview"), "");

  window.UNIVERY_CONTEXT = {
    user: { id: "merchant-user" },
    roles: ["customer", "merchant"],
    profile: { campus_id: "campus-1", university_id: "university-1" }
  };
  assert.match(workspace.render("merchant", "overview"), /partner-skeleton/);

  await new Promise(resolve => setTimeout(resolve, 0));

  assert.deepEqual(queriedTables, ["merchant_businesses", "role_applications"]);
  assert.match(rendered, /partner-onboard/);
  assert.doesNotMatch(rendered, /Workspace could not load|Please sign in to continue/);
});
