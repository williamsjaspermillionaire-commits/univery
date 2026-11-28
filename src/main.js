import { isSupabaseConfigured, supabase } from "./lib/supabase.js";
import { renderMissingConfiguration, startAuthentication } from "./auth.js";
import { createCatalogService } from "./services/catalog.mjs";
import { createCustomerCommerceService } from "./services/customer-commerce.mjs";

if (!isSupabaseConfigured) renderMissingConfiguration();
else {
  window.UNIVERY_CATALOG = createCatalogService(supabase);
  window.UNIVERY_CUSTOMER_COMMERCE = createCustomerCommerceService(supabase);
  void startAuthentication(supabase);
}
