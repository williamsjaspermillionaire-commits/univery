const BUSINESS_FIELDS = [
  "id",
  "name",
  "slug",
  "description",
  "business_type",
  "university_id",
  "campus_id",
  "public_address",
  "latitude",
  "longitude",
  "location_accuracy_m",
  "logo_path",
  "cover_path",
  "operating_hours",
  "location_note",
  "delivery_fee_kobo",
  "is_open",
  "status"
].join(",");

const CATEGORY_FIELDS = "id,business_id,name,slug,sort_order";
const PRODUCT_FIELDS = "id,business_id,category_id,name,slug,description,price_kobo,image_path,is_available";
const CLOUDINARY_IMAGE_URL = /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/[^\s"'<>]+$/i;

const TEST_BUSINESS_NAME = /^TEST\\s*[·:—-]/iu;
const TEST_BUSINESS_DESCRIPTION = /\\[TEMPORARY TEST SHOP — NOT A REAL MERCHANT\\]|This fictional listing is seeded for UNIVERY marketplace testing and will be removed before launch\\./iu;
const TEST_PRODUCT_DESCRIPTION = /Temporary UNIVERY test-catalog item for browsing, cart, checkout and order-flow QA\\./iu;

function isTemporaryTestBusiness(business) {
  return TEST_BUSINESS_NAME.test(String(business?.name || "")) ||
    TEST_BUSINESS_DESCRIPTION.test(String(business?.description || ""));
}

function isTemporaryTestProduct(product) {
  return TEST_PRODUCT_DESCRIPTION.test(String(product?.description || ""));
}

const formatCurrency = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2
});

export class CatalogError extends Error {
  constructor(stage, message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = "CatalogError";
    this.stage = stage;
  }
}

export function formatNaira(priceKobo) {
  const amount = typeof priceKobo === "number" ? priceKobo : Number(priceKobo);
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new TypeError("Catalog prices must be non-negative integer kobo amounts.");
  }
  return formatCurrency.format(amount / 100);
}

export function isSafeCloudinaryImageUrl(value) {
  return typeof value === "string" && value.length <= 2048 && CLOUDINARY_IMAGE_URL.test(value);
}

function requireUniversityId(universityId) {
  if (typeof universityId !== "string" || !universityId.trim()) {
    throw new TypeError("Choose a university before loading its marketplace.");
  }
  return universityId.trim();
}

function requireClient(client) {
  if (!client || typeof client.from !== "function") {
    throw new TypeError("A Supabase client is required to load the catalog.");
  }
}

function throwQueryError(stage, error) {
  const message = error?.message || "Could not load the marketplace.";
  throw new CatalogError(stage, message, error);
}

function safeKobo(value) {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new CatalogError("products", "A catalog item has an invalid price.");
  }
  return amount;
}

/**
 * Creates a read-only public catalog service. Supabase RLS remains the
 * authority for which rows the browser can read; these filters are not access
 * control.
 */
export function createCatalogService(client, { includeTestData = false } = {}) {
  requireClient(client);

  async function listUniversityCatalog(universityId) {
    const selectedUniversityId = requireUniversityId(universityId);
    const businessResult = await client
      .from("merchant_businesses")
      .select(BUSINESS_FIELDS)
      .eq("university_id", selectedUniversityId)
      .eq("status", "approved")
      .eq("is_open", true)
      .order("name", { ascending: true });

    if (businessResult.error) throwQueryError("businesses", businessResult.error);

    const campusIds = [...new Set((businessResult.data || []).map((business) => business.campus_id).filter(Boolean))];
    const campusResult = campusIds.length
      ? await client.from("campuses").select("id,name").in("id", campusIds)
      : { data: [], error: null };
    const campusNames = new Map((campusResult.data || []).map((campus) => [campus.id, campus.name]));
    const businesses = (businessResult.data || [])
      .filter((business) => includeTestData || !isTemporaryTestBusiness(business))
      .map((business) => ({
      id: business.id,
      name: business.name,
      slug: business.slug,
      description: business.description || "",
      type: business.business_type,
      universityId: business.university_id,
      campusId: business.campus_id,
      campusName: campusNames.get(business.campus_id) || "",
      publicAddress: business.public_address || "",
      latitude: business.latitude == null ? null : Number(business.latitude),
      longitude: business.longitude == null ? null : Number(business.longitude),
      locationAccuracyM: business.location_accuracy_m == null ? null : Number(business.location_accuracy_m),
      logoPath: business.logo_path || null,
      coverPath: business.cover_path || null,
      operatingHours: business.operating_hours || null,
      locationNote: business.location_note || null,
      deliveryFeeKobo: safeKobo(business.delivery_fee_kobo ?? 0),
      deliveryFee: formatNaira(safeKobo(business.delivery_fee_kobo ?? 0)),
      isOpen: business.is_open === true
    }));

    if (!businesses.length) {
      return { businesses: [], categories: [], products: [] };
    }

    const businessIds = businesses.map(({ id }) => id);
    const [categoryResult, productResult] = await Promise.all([
      client
        .from("product_categories")
        .select(CATEGORY_FIELDS)
        .in("business_id", businessIds)
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      client
        .from("products")
        .select(PRODUCT_FIELDS)
        .in("business_id", businessIds)
        .eq("is_available", true)
        .order("name", { ascending: true })
    ]);

    if (categoryResult.error) throwQueryError("categories", categoryResult.error);
    if (productResult.error) throwQueryError("products", productResult.error);

    const activeBusinessIds = new Set(businessIds);
    const categories = (categoryResult.data || [])
      .filter((category) => activeBusinessIds.has(category.business_id))
      .map((category) => ({
        id: category.id,
        businessId: category.business_id,
        name: category.name,
        slug: category.slug,
        sortOrder: category.sort_order
      }));
    const categoriesById = new Map(categories.map((category) => [category.id, category]));
    const businessesById = new Map(businesses.map((business) => [business.id, business]));
    const products = (productResult.data || [])
      .filter((product) =>
        activeBusinessIds.has(product.business_id) &&
        (includeTestData || !isTemporaryTestProduct(product)) &&
        (product.category_id == null || (
          categoriesById.has(product.category_id) &&
          categoriesById.get(product.category_id).businessId === product.business_id
        ))
      )
      .map((product) => {
        const priceKobo = safeKobo(product.price_kobo);
        return {
          id: product.id,
          businessId: product.business_id,
          businessName: businessesById.get(product.business_id).name,
          categoryId: product.category_id,
          name: product.name,
          slug: product.slug,
          description: product.description || "",
          priceKobo,
          price: formatNaira(priceKobo),
          imagePath: product.image_path || null,
          isAvailable: product.is_available === true
        };
      });

    return { businesses, categories, products };
  }

  return Object.freeze({ listUniversityCatalog });
}
