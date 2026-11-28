import { isSupabaseConfigured, supabase } from "./lib/supabase.js";
import { renderMissingConfiguration, startAuthentication } from "./auth.js";

if (!isSupabaseConfigured) renderMissingConfiguration();
else void startAuthentication(supabase);
