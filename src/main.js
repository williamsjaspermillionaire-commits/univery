import "./accessibility.js";
import "./pwa.js";
import "./motion-effects.js";
import { firebaseApp } from "./firebase.js";
import { isSupabaseConfigured, supabase } from "./lib/supabase.js";
import { renderMissingConfiguration, startAuthentication } from "./auth.js";
import { createCatalogService, isSafeCloudinaryImageUrl } from "./services/catalog.mjs";
import { createCustomerCommerceService } from "./services/customer-commerce.mjs";
import { createReferralService } from "./services/referrals.mjs";
import { createPushNotificationService } from "./services/push-notifications.js";
import { createMapService } from "./services/map.mjs";
import { createNotificationService } from "./services/notifications.mjs";
import { startAdminPortal } from "./admin-access.js";
import "./partner-workspaces.js";

let leafletLoadPromise = null;
async function ensureLeaflet() {
  if (window.L) return window.L;
  if (!leafletLoadPromise) {
    leafletLoadPromise = import("./map-libraries.js")
      .then(module => module.installMapLibraries())
      .catch(error => { leafletLoadPromise = null; throw error; });
  }
  return leafletLoadPromise;
}

window.UNIVERY_FIREBASE = firebaseApp;
window.UNIVERY_IS_SAFE_CLOUDINARY_IMAGE_URL = isSafeCloudinaryImageUrl;

if (window.location.pathname.startsWith("/admin")) {
  startAdminPortal();
} else if (isSupabaseConfigured) {
  window.UNIVERY_CATALOG = createCatalogService(supabase);
  window.UNIVERY_CUSTOMER_COMMERCE = createCustomerCommerceService(supabase);
  window.UNIVERY_REFERRALS = createReferralService(supabase);
  window.UNIVERY_PUSH = createPushNotificationService(supabase);
  window.UNIVERY_MAP = createMapService({ client: supabase, apiKey: import.meta.env.VITE_GEOAPIFY_API_KEY, tileProvider: import.meta.env.VITE_MAP_TILE_PROVIDER });
  window.UNIVERY_NOTIFICATIONS = createNotificationService(supabase);
  // Authentication and the marketplace must not wait for an optional map bundle.
  // Start the app immediately, then upgrade the compatibility map if Leaflet arrives.
  void startAuthentication(supabase);
  void ensureLeaflet()
    .then(() => window.dispatchEvent(new Event("univery:leaflet-ready")))
    .catch((error) => console.error("[campus-map] Map libraries could not load", error));
} else {
  renderMissingConfiguration();
}
