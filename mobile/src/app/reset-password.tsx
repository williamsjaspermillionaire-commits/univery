import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
} from "react-native";
import { Redirect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../providers/auth-provider";
import { supabase } from "../lib/supabase";
import { colors } from "../ui/theme";

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { session, loading } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const updatePassword = async () => {
    if (!supabase) return;
    setError("");
    if (password.length < 12) {
      setError("Use a password with at least 12 characters.");
      return;
    }
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      router.replace("/(app)");
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not update your password.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <SafeAreaView style={styles.container}><ActivityIndicator color={colors.green} /></SafeAreaView>;
  if (!session) return <Redirect href="/(auth)/sign-in" />;

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <Text style={styles.eyebrow}>ACCOUNT SECURITY</Text>
      <Text style={styles.title}>Choose a new password.</Text>
      <TextInput
        accessibilityLabel="New password"
        autoComplete="new-password"
        onChangeText={setPassword}
        placeholder="New password (12+ characters)"
        secureTextEntry
        style={styles.input}
        value={password}
      />
      <TextInput
        accessibilityLabel="Confirm new password"
        autoComplete="new-password"
        onChangeText={setConfirmation}
        placeholder="Confirm new password"
        secureTextEntry
        style={styles.input}
        value={confirmation}
      />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable disabled={busy} onPress={() => void updatePassword()} style={styles.button}>
        {busy ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.buttonText}>Update password</Text>}
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24 },
  eyebrow: { color: colors.green, fontSize: 12, fontWeight: "800", letterSpacing: 1.2 },
  title: { color: colors.ink, fontSize: 30, fontWeight: "800", marginBottom: 24, marginTop: 8 },
  input: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 14, borderWidth: 1, color: colors.ink, fontSize: 16, marginBottom: 14, minHeight: 54, paddingHorizontal: 14 },
  error: { color: colors.danger, marginBottom: 12 },
  button: { alignItems: "center", backgroundColor: colors.lime, borderRadius: 15, justifyContent: "center", minHeight: 54 },
  buttonText: { color: colors.ink, fontWeight: "800" },
});
