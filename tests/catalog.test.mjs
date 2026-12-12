import test from "node:test";
import assert from "node:assert/strict";
import { CatalogError, createCatalogService, formatNaira, isSafeCloudinaryImageUrl } from "../src/services/catalog.mjs";

function fakeSupabase(results) {
  const calls = [];
  const client = {
    from(table) {
      const call = { table, select: null, filters: [], orders: [] };
      calls.push(call);
      const query = {
        select(fields) { call.select = fields; return query; },
        eq(column, value) { call.filters.push(["eq", column, value]); return query; },
        in(column, values) { call.filters.push(["in", column, values]); return query; },
        order(column, options) { call.orders.push([column, options]); return query; },
        then(resolve, reject) { return Promise.resolve(results[table] || { data: [], error: null }).then(resolve, reject); }
      };
      return query;
    }
  };
  return { client, calls };
}

const business = {
  id: "business-1",
  name: "Choba Kitchen",
  slug: "choba-kitchen",
  description: null,
  business_type: "restaurant",
  university_id: "university-1",
  campus_id: "campus-1",
  logo_path: null,
  cover_path: null,
  delivery_fee_kobo: 35000,
  is_open: true,
  status: "approved"
};
const category = {
  id: "category-1",
  business_id: "business-1",
  name: "Meals",
  slug: "meals",
  sort_order: 1
};
const product = {
  id: "product-1",
  business_id: "business-1",
  category_id: "category-1",
  name: "Jollof rice",
  slug: "jollof-rice",
  description: "Rice and chicken",
  price_kobo: 380000,
  image_path: "https://res.cloudinary.com/ubgfcxf0/image/upload/test.jpg",
  is_available: true
};

test("loads approved open businesses across the selected university and active category products", async () => {
  const { client, calls } = fakeSupabase({
    merchant_businesses: { data: [business], error: null },
    campuses: { data: [{ id: "campus-1", name: "Choba" }], error: null },
    product_categories: { data: [category], error: null },
    products: { data: [product], error: null }
  });
  const catalog = await createCatalogService(client).listUniversityCatalog(" university-1 ");

  assert.deepEqual(catalog.businesses.map((entry) => entry.name), ["Choba Kitchen"]);
  assert.deepEqual(catalog.categories.map((entry) => entry.name), ["Meals"]);
  assert.equal(catalog.products[0].priceKobo, 380000);
  assert.equal(catalog.products[0].businessName, "Choba Kitchen");
  assert.equal(catalog.businesses[0].campusName, "Choba");
  assert.equal(catalog.products[0].imagePath, product.image_path);
  assert.match(catalog.products[0].price, /₦3,800/);
  assert.deepEqual(calls.find((call) => call.table === "merchant_businesses").filters, [
    ["eq", "university_id", "university-1"],
    ["eq", "status", "approved"],
    ["eq", "is_open", true]
  ]);
  assert.deepEqual(calls.find((call) => call.table === "product_categories").filters, [
    ["in", "business_id", ["business-1"]],
    ["eq", "is_active", true]
  ]);
  assert.deepEqual(calls.find((call) => call.table === "products").filters, [
    ["in", "business_id", ["business-1"]],
    ["eq", "is_available", true]
  ]);
});

test("does not query categories or products when no approved open university businesses exist", async () => {
  const { client, calls } = fakeSupabase({
    merchant_businesses: { data: [], error: null }
  });
  const catalog = await createCatalogService(client).listUniversityCatalog("university-1");
  assert.deepEqual(catalog, { businesses: [], categories: [], products: [] });
  assert.deepEqual(calls.map((call) => call.table), ["merchant_businesses"]);
});

test("filters products whose business or category does not match the approved catalog", async () => {
  const { client } = fakeSupabase({
    merchant_businesses: { data: [business], error: null },
    product_categories: { data: [category], error: null },
    products: { data: [
      product,
      { ...product, id: "wrong-business", business_id: "other-business" },
      { ...product, id: "wrong-category-business", business_id: "other-business" },
      { ...product, id: "inactive-category", category_id: "missing-category" },
      { ...product, id: "uncategorized", category_id: null }
    ], error: null }
  });
  const catalog = await createCatalogService(client).listUniversityCatalog("university-1");
  assert.deepEqual(catalog.products.map(({ id }) => id), ["product-1", "uncategorized"]);
});

test("surfaces query errors with the failing catalog stage and never falls back to fixtures", async () => {
  const { client } = fakeSupabase({
    merchant_businesses: { data: null, error: { message: "permission denied" } }
  });
  await assert.rejects(
    createCatalogService(client).listUniversityCatalog("university-1"),
    (error) => error instanceof CatalogError && error.stage === "businesses" && /permission denied/.test(error.message)
  );
});

test("requires a university and rejects unsafe prices", async () => {
  const { client } = fakeSupabase({});
  const catalog = createCatalogService(client);
  await assert.rejects(catalog.listUniversityCatalog(" "), /Choose a university/);
  assert.equal(formatNaira(380000), "₦3,800");
  assert.throws(() => formatNaira(-1), /non-negative/);
  assert.throws(() => formatNaira(Number.MAX_SAFE_INTEGER + 1), /non-negative/);
});

test("accepts only bounded HTTPS Cloudinary image URLs for catalog presentation", () => {
  assert.equal(isSafeCloudinaryImageUrl("https://res.cloudinary.com/univery/image/upload/store/meal.jpg"), true);
  assert.equal(isSafeCloudinaryImageUrl("http://res.cloudinary.com/univery/image/upload/store/meal.jpg"), false);
  assert.equal(isSafeCloudinaryImageUrl("https://images.example.com/meal.jpg"), false);
  assert.equal(isSafeCloudinaryImageUrl("javascript:alert(1)"), false);
  assert.equal(isSafeCloudinaryImageUrl(`https://res.cloudinary.com/univery/image/upload/${"a".repeat(2050)}`), false);
});


test("hides explicitly marked temporary QA shops and products by default", async () => {
  const testBusiness = {
    ...business,
    id: "business-test",
    name: "TEST · Choba Grill House",
    slug: "test-choba-grill-house",
    description: "[TEMPORARY TEST SHOP — NOT A REAL MERCHANT] This fictional listing is seeded for UNIVERY marketplace testing and will be removed before launch."
  };
  const testCategory = { ...category, id: "category-test", business_id: "business-test", name: "Test meals" };
  const testProduct = {
    ...product,
    id: "product-test",
    name: "Temporary sample meal",
    description: "Temporary UNIVERY test-catalog item for browsing, cart, checkout and order-flow QA."
  };
  const testStoreProduct = {
    ...testProduct,
    id: "product-test-store",
    business_id: "business-test",
    category_id: "category-test"
  };
  const { client } = fakeSupabase({
    merchant_businesses: { data: [business, testBusiness], error: null },
    campuses: { data: [{ id: "campus-1", name: "Choba" }], error: null },
    product_categories: { data: [category, testCategory], error: null },
    products: { data: [product, testProduct, testStoreProduct], error: null }
  });

  const catalog = await createCatalogService(client).listUniversityCatalog("university-1");
  assert.deepEqual(catalog.businesses.map(({ id }) => id), ["business-1"]);
  assert.deepEqual(catalog.categories.map(({ id }) => id), ["category-1"]);
  assert.deepEqual(catalog.products.map(({ id }) => id), ["product-1"]);
});

test("allows explicitly marked QA catalog data only when the caller opts in", async () => {
  const testBusiness = {
    ...business,
    id: "business-test",
    name: "TEST · Choba Grill House",
    slug: "test-choba-grill-house",
    description: "[TEMPORARY TEST SHOP — NOT A REAL MERCHANT] This fictional listing is seeded for UNIVERY marketplace testing and will be removed before launch."
  };
  const testCategory = { ...category, id: "category-test", business_id: "business-test", name: "Test meals" };
  const testProduct = {
    ...product,
    id: "product-test",
    name: "Temporary sample meal",
    description: "Temporary UNIVERY test-catalog item for browsing, cart, checkout and order-flow QA."
  };
  const testStoreProduct = {
    ...testProduct,
    id: "product-test-store",
    business_id: "business-test",
    category_id: "category-test"
  };
  const { client } = fakeSupabase({
    merchant_businesses: { data: [business, testBusiness], error: null },
    campuses: { data: [{ id: "campus-1", name: "Choba" }], error: null },
    product_categories: { data: [category, testCategory], error: null },
    products: { data: [product, testProduct, testStoreProduct], error: null }
  });

  const catalog = await createCatalogService(client, { includeTestData: true }).listUniversityCatalog("university-1");
  assert.deepEqual(catalog.businesses.map(({ id }) => id), ["business-1", "business-test"]);
  assert.deepEqual(catalog.categories.map(({ id }) => id), ["category-1", "category-test"]);
  assert.deepEqual(catalog.products.map(({ id }) => id), ["product-1", "product-test", "product-test-store"]);
});
