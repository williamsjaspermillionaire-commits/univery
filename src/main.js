import { isSupabaseConfigured, supabase } from "./lib/supabase.js";
import { renderMissingConfiguration, startAuthentication } from "./auth.js";
import { createCatalogService } from "./services/catalog.mjs";
import { createCustomerCommerceService } from "./services/customer-commerce.mjs";
import { createReferralService } from "./services/referrals.mjs";
import { startAdminPortal } from "./admin-access.js";
import "./partner-workspaces.js";\nimport "./partner-workspaces.js";

if (window.location.pathname.startsWith("/admin")) {
  startAdminPortal();
} else if (isSupabaseConfigured) {
  window.UNIVERY_CATALOG = createCatalogService(supabase);
  window.UNIVERY_CUSTOMER_COMMERCE = createCustomerCommerceService(supabase);
  window.UNIVERY_REFERRALS = createReferralService(supabase);
  void startAuthentication(supabase);
} else {
  renderMissingConfiguration();
}
