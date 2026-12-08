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

let leafletLoadPromise = null;
async function ensureLeaflet() {
  if (window.L) return true;
  if (!leafletLoadPromise) {
    leafletLoadPromise = (async () => {
      const sources = [
        "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js",
        "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js",
        "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
      ];
      let lastError = null;
      for (const source of sources) {
        if (window.L) return true;
        try {
          await new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = source;
            script.async = true;
            script.onload = resolve;
            script.onerror = () => reject(new Error("Leaflet CDN failed: " + source));
            document.head.appendChild(script);
          });
          if (window.L) return true;
          lastError = new Error("Leaflet loaded without exposing its map API.");
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError || new Error("No Leaflet source could be loaded.");
    })().catch((error) => {
      leafletLoadPromise = null;
      throw error;
    });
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
  window.UNIVERY_MAP = createMapService({ client: supabase, apiKey: import.meta.env.VITE_GEOAPIFY_API_KEY });
  window.UNIVERY_NOTIFICATIONS = createNotificationService(supabase);
  void ensureLeaflet()
    .catch((error) => console.error("[campus-map] Leaflet backup loader failed", error))
    .finally(() => { void startAuthentication(supabase); });
} else {
  renderMissingConfiguration();
}
