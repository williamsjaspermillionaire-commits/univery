import { createClient } from "@supabase/supabase-js";
import { createAuthStorage } from "./auth-storage.mjs";
import { readAppleAvailability } from "./apple-provider.mjs";

const env = import.meta.env;
const url = (env.VITE_SUPABASE_URL || "").trim();
const publicKey = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || "").trim();
const browserStorage = (name) => {
  try { return globalThis[name]; } catch { return undefined; }
};
const authStorage = createAuthStorage({
  localStorage: browserStorage("localStorage"),
  sessionStorage: browserStorage("sessionStorage"),
  storageKey: "univery-auth-v1"
});

export { authStorage };

export const isSupabaseConfigured = Boolean(
  url.startsWith("https://") && publicKey && !/your-|placeholder|example/i.test(publicKey)
);

export const supabase = isSupabaseConfigured
  ? createClient(url, publicKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
        flowType: "pkce",
        storageKey: "univery-auth-v1",
        storage: authStorage
      }
    })
  : null;

export const getAppleProviderAvailability = () => isSupabaseConfigured
  ? readAppleAvailability(url, publicKey) : Promise.resolve(null);

export function errorMessage(error) {
  if (!error) return "Something went wrong. Please try again.";
  const message = String(error.message || "");
  if (/Invalid login credentials/i.test(message)) return "That email and password do not match.";
  if (/Email not confirmed/i.test(message)) return "Check your inbox and verify your email before signing in.";
  if (/rate limit|too many requests/i.test(message)) return "Too many attempts. Wait a little and try again.";
  if (/Failed to fetch|NetworkError|fetch failed/i.test(message)) return "Could not reach UNIVERY. Check your connection and try again.";
  return "We could not complete that request. Please try again shortly.";
}
