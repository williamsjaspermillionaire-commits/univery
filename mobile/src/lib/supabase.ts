import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { createChunkedSecureStorage } from "./chunked-secure-storage.mjs";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? "";
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";

const isConfigured =
  supabaseUrl.startsWith("https://") &&
  Boolean(supabaseKey) &&
  !/your-|placeholder|example/i.test(supabaseKey);

const secureStorage = Platform.OS === "web"
  ? undefined
  : createChunkedSecureStorage({
      getItemAsync: (key: string) => SecureStore.getItemAsync(key),
      setItemAsync: (key: string, value: string) =>
        SecureStore.setItemAsync(key, value, {
          keychainAccessible: SecureStore.WHEN_UNLOCKED,
        }),
      deleteItemAsync: (key: string) => SecureStore.deleteItemAsync(key),
    });

export const supabase = isConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: false,
        flowType: "pkce",
        persistSession: true,
        storageKey: "univery-auth-v1",
        ...(secureStorage ? { storage: secureStorage } : {}),
      },
    })
  : null;

export const supabaseConfigured = Boolean(supabase);
