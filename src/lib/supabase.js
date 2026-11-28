import { createClient } from "@supabase/supabase-js";

const env = import.meta.env;
const url = (env.VITE_SUPABASE_URL || "").trim();
const anonKey = (env.VITE_SUPABASE_ANON_KEY || "").trim();

export const isSupabaseConfigured = Boolean(
  url.startsWith("https://") && anonKey && !/your-|placeholder|example/i.test(anonKey)
);

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true
      }
    })
  : null;

export function errorMessage(error) {
  if (!error) return "Something went wrong. Please try again.";
  const message = String(error.message || "");
  if (/Invalid login credentials/i.test(message)) return "That email and password do not match.";
  if (/Email not confirmed/i.test(message)) return "Check your inbox and verify your email before signing in.";
  if (/rate limit|too many requests/i.test(message)) return "Too many attempts. Wait a little and try again.";
  if (/Failed to fetch|NetworkError|fetch failed/i.test(message)) return "Could not reach UNIVERY. Check your connection and try again.";
  return message || "Something went wrong. Please try again.";
}
