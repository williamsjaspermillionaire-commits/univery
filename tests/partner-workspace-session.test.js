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

function loadWorkspace(window, document, extra = {}) {
  vm.runInNewContext(source.replace(/^import .*;\r?\n/gm, ""), {
    window, document, console, crypto: require("node:crypto").webcrypto,
    ...extra,
  }, { filename: "partner-workspaces.js" });
  return window.UNIVERY_PARTNER_WORKSPACE;
}

const waitTick = () => new Promise(resolve => setImmediate(resolve));

test("dual-role workspaces isolate order data and ignore stale asynchronous results", async () => {
  let releaseMerchant;
  const delayedMerchant = new Promise(resolve => { releaseMerchant = resolve; });
  let queryingMerchant = true;
  const calls = [];
  const fakeOrders = {
    merchant: [{ id: "merchant-order", status: "placed", payment_status: "paid", order_items: [{product_name:"MERCHANT ONLY",quantity:1}], delivery_address_snapshot: { label: "Merchant customer" }}],
    rider: [{ id: "rider-order", status: "rider_assigned", payment_status: "paid", assigned_rider_id:"multi-user", order_items: [{product_name:"RIDER ONLY",quantity:1}], merchant_businesses: {name:"Other store"} }]
  };
  const client = {
    from(table) {
      const filters = {};
      const q = { select(){return this}, eq(k,v){filters[k]=v;return this}, order(){return this}, limit(){return this},in(){return this},maybeSingle(){return this},then(resolve,reject){
        calls.push({table,filters:{...filters}});
        let data = [];
        if(table==="merchant_businesses") {
          if(queryingMerchant){queryingMerchant=false;return delayedMerchant.then(resolve,reject)}
          data=[{id:"merch-1",name:"<unsafe store>",status:"approved",is_open:true}];
        }
        if(table==="orders")data=filters.business_id?fakeOrders.merchant:fakeOrders.rider;
        if(table==="rider_profiles")data={status:"approved",is_available:true};
        return Promise.resolve({data,error:null}).then(resolve,reject);
      }};
      return q;
    },
    async rpc(){return {data:[],error:null}},
    channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){}
  };
  const window={UNIVERY_SUPABASE:client,UNIVERY_CONTEXT:{user:{id:"multi-user"},roles:["customer","merchant","rider"], profile:{full_name:"Test Rider"}},App:{isRiderLocationSharing:()=>false},setTimeout,clearTimeout,setInterval,clearInterval};
  const workspace=loadWorkspace(window,{getElementById:()=>null});
  try {
    assert.match(workspace.render("merchant","orders"),/partner-skeleton/);
    await waitTick();
    assert.match(workspace.render("rider","deliveries"),/partner-skeleton/);
    await waitTick();
    assert.match(workspace.render("rider","deliveries"),/RIDER ONLY/);
    assert.doesNotMatch(workspace.render("rider","deliveries"),/MERCHANT ONLY/);
    assert.match(workspace.render("rider","deliveries"),/Online · GPS off/);
    releaseMerchant({data:[{id:"merch-1",name:"<unsafe store>",status:"approved",is_open:true}],error:null});
    await waitTick();
    assert.match(workspace.render("rider","deliveries"),/RIDER ONLY/);
    assert.doesNotMatch(workspace.render("rider","deliveries"),/MERCHANT ONLY/);
    workspace.render("merchant","orders");
    await waitTick();
    const merchant=workspace.render("merchant","orders");
    assert.match(merchant,/MERCHANT ONLY/);
    assert.doesNotMatch(merchant,/RIDER ONLY|<unsafe store>/);
    assert.match(merchant,/&lt;unsafe store&gt;/);
  } finally {workspace.stopRealtime()}
});

test("merchant recapture sets only GPS metadata and resets consent without touching file inputs", async () => {
  const fields={latitude:{value:""},longitude:{value:""},location_accuracy:{value:""},location_captured_at:{value:""},location_confirmed:{checked:true}};
  const form={isConnected:true,elements:{namedItem:name=>fields[name]}};
  const status={textContent:"",closest:()=>form};
  const confirmation={hidden:true};
  const window={};
  const document={getElementById:id=>id==="merchant-location-status"?status:confirmation};
  loadWorkspace(window,document,{navigator:{geolocation:{getCurrentPosition(success){success({coords:{latitude:4.9,longitude:6.93,accuracy:20}})}}}});
  await window.Partner.captureStoreLocation();
  assert.equal(fields.latitude.value,"4.9");
  assert.equal(fields.longitude.value,"6.93");
  assert.equal(fields.location_accuracy.value,"20");
  assert.equal(fields.location_confirmed.checked,false);
  assert.equal(confirmation.hidden,false);
});

test("missing secure migration displays rider blocker without attaching listeners to missing form", () => {
  const closeButton={addEventListener(){},focus(){}};
  const modal={setAttribute(){},querySelector(sel){return sel===".partner-modal-close"?closeButton:null}};
  const window={UNIVERY_CONTEXT:{riderApplicationAvailable:false,applications:[]}};
  let mounted;
  loadWorkspace(window,{getElementById:()=>null,createElement:()=>modal,body:{append(node){mounted=node}}});
  assert.doesNotThrow(()=>window.Partner.applicationForm("rider"));
  assert.equal(mounted,modal);
  assert.match(modal.innerHTML,/Secure rider verification is not available yet/);
});
