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
    coverPath: "",
    logoPath: ""
  })),
  categories: [
    { id: "food", name: "Food" },
    { id: "drinks", name: "Drinks" },
    { id: "food-secondary", name: "Food" }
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
      profile: { campus_id: "campus-1" },
      campusLabel: "University of Port Harcourt · Choba"
    },
    UNIVERY_CATALOG: { async listCampusCatalog() { return catalog; } },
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

test("live customer home previews approved listings and keeps discovery tools on Explore", async () => {
  const { app, host } = await startCustomerApp();

  assert.match(host.innerHTML, /live-marketplace-home/);
  assert.match(host.innerHTML, /Choba Store 1/);
  assert.match(host.innerHTML, /Available campus items/);
  assert.equal((host.innerHTML.match(/class="merchant-card live-merchant-card"/g) || []).length, 3);
  assert.equal((host.innerHTML.match(/class="product-card live-product-card"/g) || []).length, 4);
  assert.equal((host.innerHTML.match(/class="live-category-tile"/g) || []).length, 2);
  assert.doesNotMatch(host.innerHTML, /campus-explore-map|class="filter-pill/);

  app.setPage("explore");
  assert.match(host.innerHTML, /live-marketplace-explore/);
  assert.match(host.innerHTML, /campus-explore-map/);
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
