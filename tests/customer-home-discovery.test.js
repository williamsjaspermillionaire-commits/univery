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

async function startCustomerApp() {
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
    UNIVERY_CATALOG: { async listUniversityCatalog() { return catalog; } },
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

test("live customer home previews approved listings and shows the campus map on Home and Explore", async () => {
  const { app, host } = await startCustomerApp();

  assert.match(host.innerHTML, /live-marketplace-home/);
  assert.match(host.innerHTML, /Choba Store 1/);
  assert.match(host.innerHTML, /Available campus items/);
  assert.equal((host.innerHTML.match(/class="merchant-card live-merchant-card"/g) || []).length, 3);
  assert.equal((host.innerHTML.match(/class="product-card live-product-card"/g) || []).length, 4);
  assert.equal((host.innerHTML.match(/class="live-category-tile"/g) || []).length, 2);
  assert.match(host.innerHTML, /campus-explore-map/);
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
  assert.match(host.innerHTML, /Choose walking, bicycle, motorbike, bus or public-transport directions/);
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
  assert.equal((host.innerHTML.match(/class="product-card live-product-card"/g) || []).length, 4);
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
