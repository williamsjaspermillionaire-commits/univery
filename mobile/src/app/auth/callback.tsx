import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../lib/supabase";
import { colors } from "../../ui/theme";

export default function AuthCallbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    code?: string;
    token_hash?: string;
    type?: string;
    error_description?: string;
  }>();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const completeAuthentication = async () => {
      if (!supabase) {
        setError("Account service is not configured.");
        return;
      }
      if (params.error_description) {
        setError(params.error_description);
        return;
      }
      try {
        if (typeof params.code === "string") {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(params.code);
          if (exchangeError) throw exchangeError;
        } else if (typeof params.token_hash === "string" && params.type) {
          const { error: verifyError } = await supabase.auth.verifyOtp({
            token_hash: params.token_hash,
            type: params.type as "signup" | "recovery" | "email",
          });
          if (verifyError) throw verifyError;
        } else {
          throw new Error("This sign-in link is invalid or has expired.");
        }
        if (active) {
          router.replace(params.type === "recovery" ? "/reset-password" : "/(app)");
        }
      } catch (callbackError) {
        if (active) setError(callbackError instanceof Error ? callbackError.message : "Could not complete sign in.");
      }
    };
    void completeAuthentication();
    return () => { active = false; };
  }, [params.code, params.error_description, params.token_hash, params.type, router]);

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      {error ? (
        <>
          <Text style={styles.title}>Could not verify this link.</Text>
          <Text style={styles.copy}>{error}</Text>
          <Pressable onPress={() => router.replace("/(auth)/sign-in")} style={styles.button}>
            <Text style={styles.buttonText}>Return to sign in</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.green} />
          <Text style={styles.copy}>Verifying your secure sign-in link…</Text>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", flex: 1, justifyContent: "center", padding: 28 },
  title: { color: colors.ink, fontSize: 22, fontWeight: "800", textAlign: "center" },
  copy: { color: colors.muted, lineHeight: 22, marginTop: 14, textAlign: "center" },
  button: { backgroundColor: colors.lime, borderRadius: 14, marginTop: 24, paddingHorizontal: 20, paddingVertical: 15 },
  buttonText: { color: colors.ink, fontWeight: "800" },
});
