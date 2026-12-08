import "./pwa.js";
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

async function ensureLeaflet() {
  if (window.L) return true;
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js";
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error("The map library could not be loaded from the backup CDN."));
    document.head.appendChild(script);
  });
  if (!window.L) throw new Error("Leaflet loaded without exposing its map API.");
  return true;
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
  window.UNIVERY_MAP = createMapService({ client: supabase, apiKey: import.meta.env.VITE_GEOAPIFY_API_KEY });
  window.UNIVERY_NOTIFICATIONS = createNotificationService(supabase);
  void ensureLeaflet()
    .catch((error) => console.error("[campus-map] Leaflet backup loader failed", error))
    .finally(() => { void startAuthentication(supabase); });
} else {
  renderMissingConfiguration();
}
