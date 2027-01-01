const test = require("node:test");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const domain = require("../domain.js");

const catalog = {
  businesses: Array.from({ length: 4 }, (_, index) => ({
    id: `store-${index + 1}`,
    name: `Choba Store ${index + 1}`,
    description: "Campus meals and essentials",
    type: "Store",
    deliveryFee: "₦300",
    publicAddress: "University of Port Harcourt · Choba",
    isOpen: true,
    coverPath: "",
    logoPath: "",
    operatingHours: index === 0 ? {
      monday: { closed: false, open: "09:00", close: "18:00" },
      tuesday: { closed: true, open: null, close: null },
      wednesday: { closed: true, open: null, close: null },
      thursday: { closed: true, open: null, close: null },
      friday: { closed: true, open: null, close: null },
      saturday: { closed: true, open: null, close: null },
      sunday: { closed: true, open: null, close: null }
    } : null
  })),
  categories: [
    { id: "food", businessId: "store-1", name: "Food" },
    { id: "drinks", businessId: "store-1", name: "Drinks" },
    { id: "food-secondary", businessId: "store-2", name: "Food" }
  ],
  products: Array.from({ length: 5 }, (_, index) => ({
    id: `product-${index + 1}`,
    businessId: `store-${(index % 4) + 1}`,
    businessName: `Choba Store ${(index % 4) + 1}`,
    categoryId: index === 4 ? "drinks" : "food",
    name: index === 0 ? "Jollof rice" : `Campus item ${index + 1}`,
    description: "Available from an approved campus store",
    price: "₦2,500",
    imagePath: "https://res.cloudinary.com/univery/image/upload/sample.jpg"
  }))
};

async function startCustomerApp({ customerCatalog = catalog, commerce = null, catalogRequest = null } = {}) {
  const source = await readFile(path.join(__dirname, "..", "app.js"), "utf8");
  const values = new Map();
  const host = { innerHTML: "" };
  const document = {
    activeElement: null,
    documentElement: { dataset: {}, style: {} },
    body: { classList: { toggle() {} } },
    getElementById(id) { return id === "app" ? host : null; },
    querySelector() { return null; }
  };
  const window = {
    UNIVERY_CONTEXT: {
      preview: false,
      roles: ["customer"],
      user: { id: "customer-1" },
      profile: { campus_id: "campus-1", university_id: "university-1" },
      campusLabel: "University of Port Harcourt · Choba"
    },
    UNIVERY_CATALOG: { async listUniversityCatalog() { return catalogRequest ? catalogRequest() : customerCatalog; } },
    UNIVERY_CUSTOMER_COMMERCE: commerce,
    UNIVERY_IS_SAFE_CLOUDINARY_IMAGE_URL(url) { return url.startsWith("https://res.cloudinary.com/"); },
    UniveryDomain: domain,
    addEventListener() {},
    clearTimeout() {},
    setTimeout() { return 1; },
    scrollTo() {},
    matchMedia() { return { matches: false, addEventListener() {} }; }
  };
  window.location = { search: "", origin: "http://localhost", pathname: "/", assign() {} };
  window.document = document;
  const localStorage = {
    getItem(key) { return values.get(key) || null; },
    setItem(key, value) { values.set(key, String(value)); }
  };
  vm.runInNewContext(source, {
    window,
    document,
    localStorage,
    location: window.location,
    URLSearchParams,
    crypto: require("node:crypto").webcrypto,
    console
  }, { filename: "app.js" });
  await new Promise((resolve) => setImmediate(resolve));
  return { app: window.App, host };
}

test("live customer home prioritizes shopping and opens the campus map on demand", async () => {
  const { app, host } = await startCustomerApp();

  assert.match(host.innerHTML, /live-marketplace-home/);
  assert.match(host.innerHTML, /Choba Store 1/);
  assert.match(host.innerHTML, /Available campus items/);
  assert.equal((host.innerHTML.match(/class="merchant-card live-merchant-card"/g) || []).length, 4);
  assert.equal((host.innerHTML.match(/class="product-card live-product-card"/g) || []).length, 5);
  assert.equal((host.innerHTML.match(/class="live-category-tile"/g) || []).length, 2);
  assert.doesNotMatch(host.innerHTML, /id="campus-explore-map"/);
  assert.match(host.innerHTML, /Choose a delivery location/);
  app.toggleCampusMap();
  assert.match(host.innerHTML, /id="campus-explore-map"/);
  assert.doesNotMatch(host.innerHTML, /class="filter-pill/);

  app.setPage("explore");
  assert.match(host.innerHTML, /live-marketplace-explore/);
  assert.match(host.innerHTML, /campus-explore-map/);
  assert.match(host.innerHTML, /campus-place-search/);
  assert.match(host.innerHTML, /data-place-category="library"/);
  assert.match(host.innerHTML, /data-place-category="groceries"/);
  assert.match(host.innerHTML, /data-place-category="landmarks"/);
  assert.match(host.innerHTML, /data-place-category="businesses"/);
  assert.match(host.innerHTML, /Public pins are source-reviewed directory entries/);
  assert.match(host.innerHTML, /campus-locate-me/);
  assert.match(host.innerHTML, /Alakahia and Umoku/);
  assert.match(host.innerHTML, /Choose walking, bicycle, motorbike or bus directions/);
  assert.match(host.innerHTML, /class="filter-pill/);
  assert.equal((host.innerHTML.match(/class="product-card live-product-card"/g) || []).length, 5);

  app.chooseCategory("Drinks");
  assert.equal((host.innerHTML.match(/class="merchant-card live-merchant-card"/g) || []).length, 1);
  assert.equal((host.innerHTML.match(/class="product-card live-product-card"/g) || []).length, 1);
});

test("search from the customer home opens Explore and shows matching live items", async () => {
  const { app, host } = await startCustomerApp();

  app.searchFor("jollof");

  assert.match(host.innerHTML, /live-marketplace-explore/);
  assert.match(host.innerHTML, /Products matching your search/);
  assert.match(host.innerHTML, /Jollof rice/);
  assert.equal((host.innerHTML.match(/class="product-card live-product-card"/g) || []).length, 1);
  assert.equal((host.innerHTML.match(/class="merchant-card live-merchant-card"/g) || []).length, 1);

  app.searchFor("nothing-matches");
  assert.match(host.innerHTML, /No matching stores/);
  assert.doesNotMatch(host.innerHTML, /No approved stores here yet/);

  app.setPage("home");
  assert.match(host.innerHTML, /live-marketplace-home/);
  assert.doesNotMatch(host.innerHTML, /Products matching your search/);
  assert.equal((host.innerHTML.match(/class="product-card live-product-card"/g) || []).length, 5);
});

test("approved live storefront exposes store branding, local search, categories and available products", async () => {
  const { app, host } = await startCustomerApp();

  app.openMerchant("store-1");

  assert.match(host.innerHTML, /live-store-page/);
  assert.match(host.innerHTML, /Choba Store 1/);
  assert.match(host.innerHTML, /Open now/);
  assert.match(host.innerHTML, /Opening hours · local campus time/);
  assert.match(host.innerHTML, /09:00–18:00/);
  assert.match(host.innerHTML, /Search this menu/);
  assert.match(host.innerHTML, /Menu &amp; products|Menu & products/);
  assert.match(host.innerHTML, /Available from an approved campus store/);
  assert.match(host.innerHTML, /Store navigation/);

  app.searchStore("nothing");
  assert.match(host.innerHTML, /No matching items/);
  app.clearStoreFilters();
  assert.doesNotMatch(host.innerHTML, /No matching items/);

  app.filterStore("Drinks");
  assert.doesNotMatch(host.innerHTML, /Choba Store 1[\s\S]*Jollof rice/);
});

test("live product cards open a real product detail and return to the store", async () => {
  const { app, host } = await startCustomerApp();

  app.openMerchant("store-1");
  app.openProduct("product-1");

  assert.match(host.innerHTML, /live-product-page/);
  assert.match(host.innerHTML, /Jollof rice/);
  assert.match(host.innerHTML, /Choba Store 1/);
  assert.match(host.innerHTML, /Available now/);
  assert.match(host.innerHTML, /Add to bag/);
  assert.match(host.innerHTML, /App\.openMerchant\('store-1'\)/);
});

test("customer navigation and catalogue expose selected filters, actual availability and useful recovery", async () => {
  const {app,host} = await startCustomerApp({customerCatalog:{
    ...catalog,businesses:catalog.businesses.map((store,index)=>({...store,isOpen:index === 0}))
  }});
  assert.match(host.innerHTML, /aria-label="Mobile navigation" data-customer-nav/);
  assert.match(host.innerHTML, /class="active" aria-current="page" onclick="App.setPage\('home'\)"/);
  assert.match(host.innerHTML, /merchant-open is-open[^>]*>[\s\S]*?Open now/);
  assert.match(host.innerHTML, /merchant-open is-not-open[^>]*>[\s\S]*?Closed/);
  app.chooseCategory("Drinks");
  assert.match(host.innerHTML, /class="filter-pill univery-ui-chip selected" aria-pressed="true"/);
  assert.match(host.innerHTML, /aria-current="page" onclick="App.setPage\('explore'\)"/);
  const empty = await startCustomerApp({customerCatalog:{businesses:[],products:[],categories:[]}});
  assert.match(empty.host.innerHTML, /No approved stores here yet/);
  assert.match(empty.host.innerHTML, /App.refreshCatalog\(\)">Check for stores<\/button>/);
});

const syntheticOrder = (status) => ({
  id:"order-"+status,status,payment_status:status === "awaiting_payment" ? "pending" : "paid",
  merchant_businesses:{name:"Choba Store 1"},created_at:"2026-01-01T10:00:00Z",
  order_items:[],order_events:[{to_status:"placed",created_at:"2026-01-01T10:00:00Z"}],
  delivery_address_snapshot:{label:"Synthetic address"}
});
function syntheticCommerce({addresses=[],carts=[],orders=[],quote}={}) {
  return {
    async listAddresses(){return addresses;}, async listCarts(){return carts;},
    async listOrders({orderId}={}){return orderId ? orders.filter(order=>order.id===orderId) : orders;},
    async listOrderPage({scope,page=1,pageSize=6}){
      const terminal=['delivered','completed','cancelled','rejected'];
      const matching=orders.filter(order=>terminal.includes(order.status)===(scope==='history'));
      const selected=Math.max(1,Math.min(page,Math.ceil(matching.length/pageSize)||1));
      return {orders:matching.slice((selected-1)*pageSize,selected*pageSize),page:selected,pageSize,total:matching.length};
    }, async listMyRefundRequests(){return [];},
    async quoteDelivery(){return quote;}
  };
}
const readyCart = {id:"cart-1",businessId:"store-1",items:[{id:"line-1",productId:"product-1",quantity:1}]};
const pricedCatalog = {...catalog,products:catalog.products.map(product=>({...product,priceKobo:250000}))};

test("customer bag places delivery choice before separate store totals and explains blocked checkout", async () => {
  const a=await startCustomerApp({customerCatalog:pricedCatalog,commerce:syntheticCommerce({carts:[readyCart]})});
  a.app.openCart(); await new Promise(setImmediate);
  const markup=a.host.innerHTML;
  assert.ok(markup.indexOf("DELIVERY LOCATION") < markup.indexOf("live-cart-store"));
  assert.match(markup,/Choose a delivery location above to continue/);
  assert.match(markup,/disabled>Delivery location required/);
  assert.match(markup,/Test mode/);
  const b=await startCustomerApp({customerCatalog:pricedCatalog,commerce:syntheticCommerce({
    addresses:[{id:"address-1",label:"Hostel",isDefault:true,addressLine1:"Synthetic location"}],
    carts:[readyCart],quote:{eligible:true,delivery_fee_kobo:30000}
  })});
  b.app.openCart(); await new Promise(setImmediate);
  assert.match(b.host.innerHTML,/Continue to checkout · ₦2,853\.75/);
  assert.match(b.host.innerHTML,/VAT \(7\.5%\)<\/span><strong>₦3\.75/);
});

test("order details show truthful terminal headings, active step and tracking note", async () => {
  const {app,host}=await startCustomerApp({commerce:syntheticCommerce({orders:[
    syntheticOrder("cancelled"),syntheticOrder("completed"),syntheticOrder("in_transit")
  ]})});
  app.openLiveOrder("order-cancelled");
  assert.match(host.innerHTML,/<h1>Your order was cancelled\.<\/h1>/);
  assert.match(host.innerHTML,/customer-status-terminal/);
  assert.doesNotMatch(host.innerHTML,/Up next/);
  assert.match(host.innerHTML,/Live rider tracking has ended/);
  app.openLiveOrder("order-completed");
  assert.match(host.innerHTML,/<h1>Your order is complete\.<\/h1>/);
  assert.match(host.innerHTML,/customer-status-complete/);
  app.openLiveOrder("order-in_transit");
  assert.match(host.innerHTML,/<h1>Your order is on the way\.<\/h1>/);
  assert.match(host.innerHTML,/aria-current="step"/);
  assert.match(host.innerHTML,/aria-current="page" onclick="App.setPage\('orders'\)"/);
  assert.ok(host.innerHTML.indexOf("ORDER PROGRESS") < host.innerHTML.indexOf('id="order-map-order-in_transit"'));
});

test("separate store checkouts preserve individual quotes and explain unavailable products", async()=>{
  const other={id:"cart-2",businessId:"store-2",items:[{id:"line-2",productId:"product-2",quantity:2}]};
  const unavailable={id:"cart-3",businessId:"store-3",items:[{id:"line-3",productId:"not-in-live-catalog",quantity:1}]};
  const service=syntheticCommerce({
    addresses:[{id:"address-1",label:"Hostel",isDefault:true,addressLine1:"Synthetic location"}],
    carts:[readyCart,other,unavailable],quote:{eligible:true,delivery_fee_kobo:30000}
  });
  const {app,host}=await startCustomerApp({customerCatalog:pricedCatalog,commerce:service});
  app.openCart(); await new Promise(setImmediate);
  const html=host.innerHTML;
  assert.equal((html.match(/class="live-cart-store"/g)||[]).length,3);
  assert.match(html,/Continue to checkout · ₦2,853\.75/);
  assert.match(html,/Continue to checkout · ₦5,353\.75/);
  assert.match(html,/Remove unavailable items before checking out/);
  assert.match(html,/disabled>Checkout unavailable/);
  const c=await startCustomerApp({customerCatalog:pricedCatalog,commerce:syntheticCommerce({
    addresses:[{id:"address-1",label:"Hostel",isDefault:true,addressLine1:"Synthetic location"}],
    carts:[readyCart],quote:{eligible:false,error:"Delivery is not available at this pin."}
  })});
  c.app.openCart();await new Promise(setImmediate);
  assert.match(c.host.innerHTML,/Delivery is not available at this pin\./);
  assert.match(c.host.innerHTML,/disabled>Delivery quote required/);
});

test("a late response for the previous location cannot replace the new bag total", async () => {
  let release;
  const commerce=syntheticCommerce({carts:[readyCart],addresses:[
    {id:"first",label:"Hostel",isDefault:true},{id:"second",label:"Library"}
  ]});
  commerce.quoteDelivery = ({addressId}) => addressId === "first"
    ? new Promise(resolve => {release=resolve;})
    : Promise.resolve({eligible:true,delivery_fee_kobo:30000});
  const {app,host}=await startCustomerApp({customerCatalog:pricedCatalog,commerce});
  app.openCart();
  await new Promise(setImmediate);
  app.selectAddress("second");
  await new Promise(setImmediate);
  release({eligible:true,delivery_fee_kobo:0});
  await new Promise(setImmediate);
  assert.match(host.innerHTML,/Continue to checkout · ₦2,853\.75/);
});

test("repeated checkout while order creation is in progress submits once", async () => {
  let calls=0, finish;
  const commerce=syntheticCommerce({carts:[readyCart],addresses:[{id:"test",label:"Library"}],
    quote:{eligible:true,delivery_fee_kobo:0}});
  commerce.createOrderFromCart=()=>new Promise((resolve,reject)=>{
    calls++;
    finish=()=>reject(new Error("Synthetic unavailable store"));
  });
  const {app}=await startCustomerApp({customerCatalog:pricedCatalog,commerce});
  const requests=[app.checkoutCart("cart-1"),app.checkoutCart("cart-1")];
  assert.equal(calls,1);
  finish();
  await Promise.all(requests);
});


test("opening a bag before the catalogue arrives recovers its store items", async () => {
  let deliverCatalog;
  const pending = new Promise(resolve => { deliverCatalog = resolve; });
  const commerce = syntheticCommerce({addresses:[{id:"home",label:"Hostel"}],
    quote:{eligible:true,delivery_fee_kobo:30000}});
  commerce.listCarts = async ({businessIds}) => businessIds.includes("store-1") ? [readyCart] : [];
  const {app,host} = await startCustomerApp({catalogRequest:()=>pending,commerce});
  app.openCart();
  await new Promise(setImmediate);
  deliverCatalog(pricedCatalog);
  await new Promise(setImmediate);
  await new Promise(setImmediate);
  assert.match(host.innerHTML,/Continue to checkout · ₦2,853\.75/);
  assert.doesNotMatch(host.innerHTML,/Your bag is empty/);
});

const pagedCatalog = {
  businesses: Array.from({length:17},(_,i)=>({...catalog.businesses[0],id:'store-'+(i+1),name:'Campus Store '+String(i+1).padStart(2,'0'),deliveryFeeKobo:(17-i)*10000})),
  categories:[{id:'food',businessId:'store-1',name:'Food'},{id:'drinks',businessId:'store-1',name:'Drinks'}],
  products:Array.from({length:35},(_,i)=>({...catalog.products[0],id:'product-'+(i+1),name:'Campus Item '+String(i+1).padStart(2,'0'),businessId:'store-1',businessName:'Campus Store 01',categoryId:i===34?'drinks':'food',priceKobo:(35-i)*10000}))
};
const countCards=(host,kind)=>(host.innerHTML.match(new RegExp('class="'+kind+'-card live-'+kind+'-card"','g'))||[]).length;
test('customer catalogue pagination has bounded pages, correct ranges and independent collections',async()=>{
 const {app,host}=await startCustomerApp({customerCatalog:pagedCatalog});
 assert.equal(countCards(host,'merchant'),6);assert.equal(countCards(host,'product'),8);
 assert.match(host.innerHTML,/aria-label="Stores pagination"/);assert.match(host.innerHTML,/Showing <strong>1–6<\/strong> of 17 stores/);
 app.changeCustomerPage('stores',2);assert.match(host.innerHTML,/Showing <strong>7–12<\/strong> of 17 stores/);assert.equal(countCards(host,'product'),8);
 app.changeCustomerPage('stores',999);assert.equal(countCards(host,'merchant'),5);assert.match(host.innerHTML,/Showing <strong>13–17<\/strong>/);
 app.changeCustomerPage('products',5);assert.equal(countCards(host,'product'),3);assert.match(host.innerHTML,/Showing <strong>33–35<\/strong> of 35 items/);
 const before=host.innerHTML;app.changeCustomerPage('constructor',2);app.changeCustomerPage('products',-1);app.changeCustomerPage('products',NaN);assert.equal(host.innerHTML,before);
 app.searchFor('Campus Item 35');assert.equal(countCards(host,'product'),1);assert.match(host.innerHTML,/Showing <strong>1–1<\/strong> of 1 items/);
 app.clearSearch();assert.match(host.innerHTML,/Showing <strong>1–8<\/strong>/);
});
test('sorting and category changes reset the corresponding pages without inventing ratings or ETA',async()=>{
 const {app,host}=await startCustomerApp({customerCatalog:pagedCatalog});
 app.changeCustomerPage('stores',3);app.sortCustomerResults('storeSort','price');assert.match(host.innerHTML,/Showing <strong>1–6<\/strong>/);
 assert.ok(host.innerHTML.indexOf('<h3>Campus Store 17</h3>')<host.innerHTML.indexOf('<h3>Campus Store 16</h3>'));
 app.changeCustomerPage('products',5);app.sortCustomerResults('productSort','price');assert.match(host.innerHTML,/Showing <strong>1–8<\/strong>/);
 app.chooseCategory('Drinks');assert.equal(countCards(host,'product'),1);assert.equal(countCards(host,'merchant'),1);
 assert.doesNotMatch(host.innerHTML,/min delivery|★/);
});
test('store menu pages preserve the page on detail return and reset for search and filters',async()=>{
 const {app,host}=await startCustomerApp({customerCatalog:pagedCatalog});
 app.openMerchant('store-1');assert.equal(countCards(host,'product'),12);app.changeCustomerPage('menu',3);assert.equal(countCards(host,'product'),11);
 app.openProduct('product-35');app.openMerchant('store-1');assert.match(host.innerHTML,/Showing <strong>25–35<\/strong>/);
 app.searchStore('Campus Item 35');assert.equal(countCards(host,'product'),1);assert.match(host.innerHTML,/Showing <strong>1–1<\/strong>/);
 app.clearStoreFilters();app.changeCustomerPage('menu',2);app.filterStore('Drinks');assert.equal(countCards(host,'product'),1);
});
test('server-paged orders put rejected orders in history and keep active orders separate',async()=>{
 const orders=Array.from({length:61},(_,i)=>({...syntheticOrder(i===0?'in_transit':i===1?'rejected':'completed'),id:'order-'+i}));
 const {app,host}=await startCustomerApp({customerCatalog:pagedCatalog,commerce:syntheticCommerce({orders})});
 app.setPage('orders');await new Promise(setImmediate);await new Promise(setImmediate);
 assert.match(host.innerHTML,/Showing <strong>1–6<\/strong> of 60 past orders/);assert.match(host.innerHTML,/In progress/);
 app.changeCustomerPage('historyOrders',10);await new Promise(setImmediate);await new Promise(setImmediate);
 assert.match(host.innerHTML,/Showing <strong>55–60<\/strong>/);assert.match(host.innerHTML,/On the way/);
 app.openLiveOrder('order-60');assert.match(host.innerHTML,/<h1>Your order is complete\.<\/h1>/);
});
