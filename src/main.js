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
  if (window.L) return true;
  if (!leafletLoadPromise) {
    leafletLoadPromise = (async () => {
      const loadScript = async (sources, ready, label) => {
        if (ready()) return;
        let lastError = null;
        for (const source of sources) {
          if (ready()) return;
          try {
            await new Promise((resolve, reject) => {
              const script = document.createElement("script");
              script.src = source;
              script.async = true;
              script.onload = resolve;
              script.onerror = () => reject(new Error(label + " CDN failed: " + source));
              document.head.appendChild(script);
            });
            if (ready()) return;
            lastError = new Error(label + " loaded without exposing its API.");
          } catch (error) { lastError = error; }
        }
        throw lastError || new Error("No " + label + " source could be loaded.");
      };
      const mapLibreCss = document.createElement("link");
      mapLibreCss.rel = "stylesheet";
      mapLibreCss.href = "https://cdn.jsdelivr.net/npm/maplibre-gl@2.2.1/dist/maplibre-gl.css";
      mapLibreCss.setAttribute("data-univery-maplibre", "true");
      if (!document.querySelector('link[data-univery-maplibre="true"]')) document.head.appendChild(mapLibreCss);
      try {
        await loadScript([
          "https://cdn.jsdelivr.net/npm/maplibre-gl@2.2.1/dist/maplibre-gl.js",
          "https://unpkg.com/maplibre-gl@2.2.1/dist/maplibre-gl.js"
        ], () => Boolean(window.maplibregl?.Map), "MapLibre GL");
      } catch (error) {
        console.warn("[campus-map] MapLibre could not load; a backup basemap will be used", error);
      }
      await loadScript([
        "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js",
        "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js",
        "https://cdn.bootcdn.net/ajax/libs/leaflet/1.9.4/leaflet.js",
        "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
      ], () => Boolean(window.L), "Leaflet");
      if (window.maplibregl?.Map && window.L && !window.L.maplibreGL) {
        try {
          await loadScript([
            "https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.0.20/leaflet-maplibre-gl.js",
            "https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.0.20/leaflet-maplibre-gl.js"
          ], () => typeof window.L.maplibreGL === "function", "MapLibre Leaflet bridge");
        } catch (error) {
          console.warn("[campus-map] MapLibre Leaflet bridge unavailable; a backup basemap will be used", error);
        }
      }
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
  const includeTestCatalog = import.meta.env.DEV || import.meta.env.VITE_UNIVERY_SHOW_TEST_CATALOG === "true";
  window.UNIVERY_CATALOG = createCatalogService(supabase, { includeTestData: includeTestCatalog });
  window.UNIVERY_CUSTOMER_COMMERCE = createCustomerCommerceService(supabase);
  window.UNIVERY_REFERRALS = createReferralService(supabase);
  window.UNIVERY_PUSH = createPushNotificationService(supabase);
  window.UNIVERY_MAP = createMapService({ client: supabase, apiKey: import.meta.env.VITE_GEOAPIFY_API_KEY });
  window.UNIVERY_NOTIFICATIONS = createNotificationService(supabase);
  // Authentication and the marketplace must not wait for an optional map CDN.
  // Start the app immediately, then upgrade the compatibility map if Leaflet arrives.
  void startAuthentication(supabase);
  void ensureLeaflet()
    .then(() => window.dispatchEvent(new Event("univery:leaflet-ready")))
    .catch((error) => console.error("[campus-map] Leaflet backup loader failed", error));
} else {
  renderMissingConfiguration();
}
