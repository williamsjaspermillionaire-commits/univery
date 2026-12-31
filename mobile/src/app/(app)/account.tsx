import { useScreenLoad } from "../../lib/useScreenLoad";
import { useCallback, useState } from "react";
import { useRouter } from "expo-router";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../providers/auth-provider";
import { supabase } from "../../lib/supabase";
import { colors } from "../../ui/theme";

type AccountProfile = {
  full_name: string | null;
  campus_id: string | null;
};

export default function AccountScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [campus, setCampus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const userId = session?.user.id;
  const loadAccount = useCallback(async () => {
    if (!supabase || !userId) {
      setError("Sign in to view your account.");
      setLoading(false);
      return;
    }
    setError("");
    try {
      const [profileResult, rolesResult] = await Promise.all([
        supabase.from("profiles").select("full_name,campus_id").eq("id", userId).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", userId).eq("status", "approved"),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (rolesResult.error) throw rolesResult.error;
      const nextProfile = profileResult.data as AccountProfile | null;
      setProfile(nextProfile);
      setRoles((rolesResult.data ?? []).map((item) => item.role));
      if (nextProfile?.campus_id) {
        const { data, error: campusError } = await supabase.from("campuses").select("name").eq("id", nextProfile.campus_id).maybeSingle();
        if (campusError) throw campusError;
        setCampus(data?.name ?? "");
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your account.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useScreenLoad(loadAccount);

  const signOut = async () => {
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { error: signOutError } = await supabase.auth.signOut();
    setBusy(false);
    if (signOutError) {
      setError(signOutError.message);
      return;
    }
    router.replace("/(auth)/sign-in");
  };

  if (loading) return <SafeAreaView style={styles.loading}><ActivityIndicator color={colors.green} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Text style={styles.eyebrow}>YOUR ACCOUNT</Text>
      <Text style={styles.title}>Profile</Text>
      <View style={styles.card}>
        <Text style={styles.name}>{profile?.full_name || "UNIVERY member"}</Text>
        <Text style={styles.copy}>{session?.user.email}</Text>
        <Text style={styles.label}>Campus</Text>
        <Text style={styles.copy}>{campus || "Not set up"}</Text>
        <Text style={styles.label}>Approved access</Text>
        <Text style={styles.copy}>{roles.length ? roles.join(", ") : "Customer"}</Text>
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void signOut()} style={styles.button}>
        {busy ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.buttonText}>Sign out</Text>}
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, paddingTop: 30 },
  loading: { alignItems: "center", flex: 1, justifyContent: "center" },
  eyebrow: { color: colors.green, fontSize: 11, fontWeight: "800", letterSpacing: 1.3 },
  title: { color: colors.ink, fontSize: 30, fontWeight: "800", marginTop: 7 },
  card: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 18, borderWidth: 1, marginTop: 20, padding: 18 },
  name: { color: colors.ink, fontSize: 19, fontWeight: "800" },
  label: { color: colors.ink, fontSize: 13, fontWeight: "800", marginTop: 19 },
  copy: { color: colors.muted, fontSize: 14, marginTop: 5 },
  error: { color: colors.danger, marginTop: 16 },
  button: { alignItems: "center", backgroundColor: colors.lime, borderRadius: 15, justifyContent: "center", marginTop: 22, minHeight: 54 },
  buttonText: { color: colors.ink, fontWeight: "800" },
});
