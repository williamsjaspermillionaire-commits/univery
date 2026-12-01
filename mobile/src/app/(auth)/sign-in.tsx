import { useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../providers/auth-provider";
import { supabase, supabaseConfigured } from "../../lib/supabase";
import { colors } from "../../ui/theme";

type Mode = "sign-in" | "sign-up" | "recovery";

export default function SignInScreen() {
  const router = useRouter();
  const { error: sessionError } = useAuth();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const redirectTo = Linking.createURL("auth/callback");
  const submit = async () => {
    if (!supabase) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (mode === "sign-in") {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        router.replace("/(app)");
      } else if (mode === "sign-up") {
        if (name.trim().length < 2) throw new Error("Enter your full name.");
        if (password.length < 12) throw new Error("Use a password with at least 12 characters.");
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: redirectTo,
          },
        });
        if (authError) throw authError;
        if (data.session) router.replace("/(app)");
        else setMessage("If this address is eligible for a new account, a verification link will arrive by email.");
      } else {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo,
        });
        if (authError) throw authError;
        setMessage("If an account exists for this address, a password reset link will arrive by email.");
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Authentication failed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const title = mode === "sign-in" ? "Welcome back." : mode === "sign-up" ? "Join your campus." : "Reset your password.";

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.keyboard}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <Image
          accessibilityLabel="UNIVERY"
          resizeMode="contain"
          source={require("../../../assets/univery-logo.png")}
          style={styles.brandImage}
        />
        <Text style={styles.eyebrow}>CAMPUS LIFE, MADE EASIER</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>
          {mode === "sign-in"
            ? "Sign in with the same UNIVERY account you use on the web."
            : mode === "sign-up"
              ? "Create one account for your campus community."
              : "We will send a secure recovery link if the account is registered."}
        </Text>

        {!supabaseConfigured && (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>Account service is not configured.</Text>
            <Text style={styles.noticeText}>Set the public Supabase URL and publishable key in mobile/.env.local.</Text>
          </View>
        )}

        {mode === "sign-up" && (
          <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" />
        )}
        <Field
          label="Email address"
          value={email}
          onChangeText={setEmail}
          autoComplete="email"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        {mode !== "recovery" && (
          <Field
            label={mode === "sign-up" ? "Password (12+ characters)" : "Password"}
            value={password}
            onChangeText={setPassword}
            autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
            secureTextEntry
          />
        )}

        {sessionError ? <Text accessibilityRole="alert" style={styles.error}>{sessionError}</Text> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {message ? <Text accessibilityRole="text" style={styles.message}>{message}</Text> : null}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy || !supabaseConfigured }}
          disabled={busy || !supabaseConfigured}
          onPress={() => void submit()}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, (busy || !supabaseConfigured) && styles.disabled]}
        >
          {busy ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.primaryText}>
            {mode === "sign-in" ? "Sign in" : mode === "sign-up" ? "Create account" : "Send reset link"}
          </Text>}
        </Pressable>

        {mode === "sign-in" && (
          <Pressable accessibilityRole="button" onPress={() => { setError(""); setMessage(""); setMode("recovery"); }}>
            <Text style={styles.link}>Forgot password?</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setError("");
            setMessage("");
            setMode(mode === "sign-up" ? "sign-in" : "sign-up");
          }}
        >
          <Text style={styles.link}>
            {mode === "sign-up" ? "Already have an account? Sign in" : "New to UNIVERY? Create an account"}
          </Text>
        </Pressable>
        {mode === "recovery" && (
          <Pressable accessibilityRole="button" onPress={() => { setError(""); setMessage(""); setMode("sign-in"); }}>
            <Text style={styles.link}>Back to sign in</Text>
          </Pressable>
        )}
        <Text style={styles.legal}>Merchant, rider and ambassador access requires review and approval.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  autoComplete?: "name" | "email" | "current-password" | "new-password";
  keyboardType?: "default" | "email-address";
  autoCapitalize?: "none" | "sentences";
  secureTextEntry?: boolean;
};

function Field(props: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        accessibilityLabel={props.label}
        autoCapitalize={props.autoCapitalize}
        autoComplete={props.autoComplete}
        keyboardType={props.keyboardType}
        onChangeText={props.onChangeText}
        placeholder={props.label}
        placeholderTextColor={colors.muted}
        returnKeyType="next"
        secureTextEntry={props.secureTextEntry}
        style={styles.input}
        value={props.value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  keyboard: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 24, paddingTop: 40, paddingBottom: 48, maxWidth: 560, width: "100%", alignSelf: "center" },
  brandImage: { height: 48, marginBottom: 34, width: 154 },
  eyebrow: { color: colors.green, fontSize: 12, fontWeight: "800", letterSpacing: 1.4, marginBottom: 10 },
  title: { color: colors.ink, fontSize: 34, fontWeight: "800", letterSpacing: -1.2 },
  subtitle: { color: colors.muted, fontSize: 16, lineHeight: 23, marginBottom: 26, marginTop: 8 },
  field: { marginBottom: 16 },
  label: { color: colors.ink, fontSize: 14, fontWeight: "700", marginBottom: 8 },
  input: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 14, borderWidth: 1, color: colors.ink, fontSize: 16, minHeight: 54, paddingHorizontal: 15 },
  primaryButton: { alignItems: "center", backgroundColor: colors.lime, borderRadius: 16, justifyContent: "center", marginTop: 8, minHeight: 54 },
  primaryText: { color: colors.ink, fontSize: 16, fontWeight: "800" },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.55 },
  link: { color: colors.green, fontSize: 14, fontWeight: "700", paddingVertical: 13, textAlign: "center" },
  notice: { backgroundColor: "#fff8e4", borderRadius: 14, marginBottom: 18, padding: 14 },
  noticeTitle: { color: colors.ink, fontWeight: "800", marginBottom: 4 },
  noticeText: { color: colors.muted, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14, marginBottom: 12 },
  message: { color: colors.green, fontSize: 14, marginBottom: 12 },
  legal: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 26, textAlign: "center" },
});
