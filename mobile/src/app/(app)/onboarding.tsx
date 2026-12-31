import { useScreenLoad } from "../../lib/useScreenLoad";
import { useCallback, useState } from "react";
import { useRouter } from "expo-router";
import {
  ActivityIndicator,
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
import { POLICY_COPY, PRIVACY_VERSION, TERMS_VERSION } from "../../../../src/legal.js";
import { normalizeNigerianPhone } from "../../../../src/services/identity.js";
import { supabase } from "../../lib/supabase";
import { colors } from "../../ui/theme";

type Affiliation = "student" | "staff" | "visitor" | "other";
type Preference = "food" | "drinks" | "groceries" | "services" | "parcels";
type Campus = { id: string; university_id: string; name: string; universityName: string };
type Profile = {
  full_name: string | null;
  phone: string | null;
  campus_id: string | null;
  affiliation_type: Affiliation | null;
  matric_number: string | null;
  faculty: string | null;
  department: string | null;
  academic_level: string | null;
  onboarding_preferences: Preference[] | null;
  onboarding_completed_at: string | null;
};

const preferences: { value: Preference; label: string }[] = [
  { value: "food", label: "Food" },
  { value: "drinks", label: "Drinks" },
  { value: "groceries", label: "Groceries" },
  { value: "services", label: "Services" },
  { value: "parcels", label: "Parcels" },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [campusId, setCampusId] = useState("");
  const [affiliation, setAffiliation] = useState<Affiliation>("student");
  const [matricNumber, setMatricNumber] = useState("");
  const [faculty, setFaculty] = useState("");
  const [department, setDepartment] = useState("");
  const [academicLevel, setAcademicLevel] = useState("");
  const [selectedPreferences, setSelectedPreferences] = useState<Preference[]>([]);
  const [acceptPolicies, setAcceptPolicies] = useState(false);
  const [showCampusOptions, setShowCampusOptions] = useState(false);
  const [expandedPolicy, setExpandedPolicy] = useState<"terms" | "privacy" | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadSetup = useCallback(async () => {
    if (!supabase) {
      setError("Account service is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user?.id) throw new Error("Sign in again to finish setting up your account.");

      const [profileResult, campusResult, universityResult] = await Promise.all([
        supabase.from("profiles")
          .select("full_name,phone,campus_id,affiliation_type,matric_number,faculty,department,academic_level,onboarding_preferences,onboarding_completed_at")
          .eq("id", authData.user.id)
          .maybeSingle(),
        supabase.from("campuses").select("id,university_id,name").eq("is_active", true).order("name"),
        supabase.from("universities").select("id,name").eq("is_active", true).order("name"),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (campusResult.error) throw campusResult.error;
      if (universityResult.error) throw universityResult.error;
      if (!profileResult.data) throw new Error("Your account profile is not ready yet. Sign out and sign in again.");

      const universities = new Map((universityResult.data ?? []).map((university) => [university.id, university.name]));
      const options = (campusResult.data ?? []).map((campus) => ({
        ...campus,
        universityName: universities.get(campus.university_id) ?? "University",
      }));
      const savedProfile = profileResult.data as Profile;
      setCampuses(options);
      setFullName(savedProfile.full_name ?? "");
      setPhone(savedProfile.phone ?? "");
      setCampusId(savedProfile.campus_id ?? "");
      setAffiliation(savedProfile.affiliation_type ?? "student");
      setMatricNumber(savedProfile.matric_number ?? "");
      setFaculty(savedProfile.faculty ?? "");
      setDepartment(savedProfile.department ?? "");
      setAcademicLevel(savedProfile.academic_level ?? "");
      setSelectedPreferences(savedProfile.onboarding_preferences ?? []);
      if (savedProfile.onboarding_completed_at) router.replace("/(app)");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your campus setup.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useScreenLoad(loadSetup);

  const togglePreference = (preference: Preference) => {
    setSelectedPreferences((selected) => selected.includes(preference)
      ? selected.filter((item) => item !== preference)
      : [...selected, preference]);
  };

  const submit = async () => {
    if (!supabase || busy) return;
    setError("");
    const normalizedPhone = normalizeNigerianPhone(phone);
    if (fullName.trim().length < 2 || fullName.trim().length > 120) {
      setError("Enter your name using 2 to 120 characters.");
      return;
    }
    if (!normalizedPhone) {
      setError("Enter a valid Nigerian mobile number, such as 0801 234 5678.");
      return;
    }
    if (!campuses.some((campus) => campus.id === campusId)) {
      setError("Choose an active campus.");
      return;
    }
    if (affiliation === "student" && (!matricNumber.trim() || !faculty.trim() || !department.trim() || !academicLevel.trim())) {
      setError("Students must enter their matric number, faculty, department and level.");
      return;
    }
    if (affiliation === "staff" && !department.trim()) {
      setError("Staff should enter their department.");
      return;
    }
    if (selectedPreferences.length > 5) {
      setError("Choose no more than five interests.");
      return;
    }
    if (!acceptPolicies) {
      setError("Read and accept the current Terms and Privacy Notice to finish setup.");
      return;
    }

    setBusy(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user?.id) throw new Error("Sign in again to save your profile.");
      const { error: phoneError } = await supabase.from("profiles")
        .update({ phone: normalizedPhone })
        .eq("id", authData.user.id);
      if (phoneError) throw phoneError;

      const onboardingData = {
        p_full_name: fullName.trim(),
        p_campus_id: campusId,
        p_preferences: selectedPreferences,
        p_affiliation_type: affiliation,
        p_matric_number: matricNumber.trim() || null,
        p_faculty: faculty.trim() || null,
        p_department: department.trim() || null,
        p_academic_level: academicLevel.trim() || null,
      };
      for (const step of [1, 2, 3]) {
        const { error: onboardingError } = await supabase.rpc("save_onboarding_progress", {
          ...onboardingData,
          p_step: step,
          p_accept_policies: step === 3,
        });
        if (onboardingError) throw onboardingError;
      }
      router.replace("/(app)");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not save your campus setup.");
    } finally {
      setBusy(false);
    }
  };

  const togglePolicy = (policy: "terms" | "privacy") => {
    setExpandedPolicy((current) => current === policy ? null : policy);
  };

  if (loading) {
    return <SafeAreaView style={styles.center}><ActivityIndicator color={colors.green} /></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.keyboard}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.eyebrow}>ONE CAMPUS AT A TIME</Text>
          <Text style={styles.title}>Set up your campus.</Text>
          <Text style={styles.subtitle}>This information connects your account to the correct campus community.</Text>

          <Field label="Full name" value={fullName} onChangeText={setFullName} autoComplete="name" />
          <Field label="Nigerian phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />

          <Text style={styles.label}>Campus</Text>
          <Pressable accessibilityRole="button" onPress={() => setShowCampusOptions((shown) => !shown)} style={styles.selector}>
            <Text style={campusId ? styles.selectorText : styles.placeholder}>
              {campuses.find((campus) => campus.id === campusId)
                ? `${campuses.find((campus) => campus.id === campusId)?.name} · ${campuses.find((campus) => campus.id === campusId)?.universityName}`
                : "Choose your campus"}
            </Text>
            <Text style={styles.selectorArrow}>{showCampusOptions ? "−" : "+"}</Text>
          </Pressable>
          {showCampusOptions && (
            <View style={styles.options}>
              {campuses.length ? campuses.map((campus) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: campusId === campus.id }}
                  key={campus.id}
                  onPress={() => { setCampusId(campus.id); setShowCampusOptions(false); }}
                  style={[styles.option, campusId === campus.id && styles.selectedOption]}
                >
                  <Text style={styles.optionName}>{campus.name}</Text>
                  <Text style={styles.copy}>{campus.universityName}</Text>
                </Pressable>
              )) : <Text style={styles.copy}>No active campuses are available. Try again later.</Text>}
            </View>
          )}

          <Text style={styles.label}>Your campus affiliation</Text>
          <View style={styles.chips}>
            {(["student", "staff", "visitor", "other"] as const).map((value) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: affiliation === value }}
                key={value}
                onPress={() => setAffiliation(value)}
                style={[styles.chip, affiliation === value && styles.selectedChip]}
              >
                <Text style={[styles.chipText, affiliation === value && styles.selectedChipText]}>
                  {value.charAt(0).toUpperCase() + value.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>

          {affiliation === "student" && (
            <>
              <Field label="Matric number" value={matricNumber} onChangeText={setMatricNumber} autoCapitalize="characters" />
              <Field label="Faculty" value={faculty} onChangeText={setFaculty} />
              <Field label="Department" value={department} onChangeText={setDepartment} />
              <Field label="Academic level" value={academicLevel} onChangeText={setAcademicLevel} />
            </>
          )}
          {affiliation === "staff" && <Field label="Department" value={department} onChangeText={setDepartment} />}

          <Text style={styles.label}>What are you interested in?</Text>
          <View style={styles.chips}>
            {preferences.map((preference) => {
              const selected = selectedPreferences.includes(preference.value);
              return (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  key={preference.value}
                  onPress={() => togglePreference(preference.value)}
                  style={[styles.chip, selected && styles.selectedChip]}
                >
                  <Text style={[styles.chipText, selected && styles.selectedChipText]}>{preference.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.policyNotice}>
            <Text style={styles.policyTitle}>Please review before continuing</Text>
            <Text style={styles.copy}>The current Terms and Privacy Notice are product drafts and need review before public launch.</Text>
            <View style={styles.policyLinks}>
              <Pressable onPress={() => togglePolicy("terms")}><Text style={styles.policyLink}>Read Terms</Text></Pressable>
              <Pressable onPress={() => togglePolicy("privacy")}><Text style={styles.policyLink}>Read Privacy Notice</Text></Pressable>
            </View>
            {expandedPolicy ? (
              <View style={styles.policyBody}>
                <Text style={styles.policyTitle}>{POLICY_COPY[expandedPolicy].title}</Text>
                <Text style={styles.copy}>{POLICY_COPY[expandedPolicy].version}</Text>
                <Text style={styles.copy}>{POLICY_COPY[expandedPolicy].intro}</Text>
                {POLICY_COPY[expandedPolicy].sections.map(([heading, paragraphs]) => (
                  <View key={String(heading)}>
                    <Text accessibilityRole="header" style={styles.policyTitle}>{heading}</Text>
                    {Array.isArray(paragraphs) && paragraphs.map((paragraph) => (
                      <Text key={paragraph} style={styles.policyPoint}>{paragraph}</Text>
                    ))}
                  </View>
                ))}
                <Text style={styles.copy}>{POLICY_COPY[expandedPolicy].launchNote}</Text>
              </View>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: acceptPolicies }}
            onPress={() => setAcceptPolicies((accepted) => !accepted)}
            style={styles.consent}
          >
            <View style={[styles.checkbox, acceptPolicies && styles.checkedBox]}>
              {acceptPolicies ? <Text style={styles.checkmark}>✓</Text> : null}
            </View>
            <Text style={styles.consentText}>
              I accept the Terms ({TERMS_VERSION}) and acknowledge the Privacy Notice ({PRIVACY_VERSION}).
            </Text>
          </Pressable>

          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <Pressable disabled={busy || campuses.length === 0} onPress={() => void submit()} style={[styles.submit, (busy || campuses.length === 0) && styles.disabled]}>
            {busy ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.submitText}>Save campus profile</Text>}
          </Pressable>
          <Pressable onPress={() => void loadSetup()} style={styles.retry}><Text style={styles.retryText}>Refresh campus options</Text></Pressable>
          <Text style={styles.footer}>Your choices are saved to your UNIVERY account and protected by its access policies.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  autoComplete?: "name";
  autoCapitalize?: "none" | "characters" | "sentences";
  keyboardType?: "default" | "phone-pad";
};

function Field({ label, value, onChangeText, ...props }: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize={props.autoCapitalize}
        autoComplete={props.autoComplete}
        keyboardType={props.keyboardType}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor={colors.muted}
        style={styles.input}
        value={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  keyboard: { flex: 1 },
  center: { alignItems: "center", flex: 1, justifyContent: "center" },
  content: { padding: 20, paddingTop: 16, paddingBottom: 36 },
  eyebrow: { color: colors.green, fontSize: 11, fontWeight: "800", letterSpacing: 1.3 },
  title: { color: colors.ink, fontSize: 30, fontWeight: "800", marginTop: 8 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21, marginBottom: 20, marginTop: 7 },
  field: { marginBottom: 14 },
  label: { color: colors.ink, fontSize: 13, fontWeight: "800", marginBottom: 7, marginTop: 10 },
  input: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 13, borderWidth: 1, color: colors.ink, fontSize: 15, minHeight: 50, paddingHorizontal: 13 },
  selector: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 13, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", minHeight: 50, paddingHorizontal: 13 },
  selectorText: { color: colors.ink, flex: 1, fontSize: 14 },
  placeholder: { color: colors.muted, flex: 1, fontSize: 14 },
  selectorArrow: { color: colors.green, fontSize: 20, fontWeight: "800" },
  options: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 13, borderWidth: 1, marginTop: 6, maxHeight: 220, overflow: "scroll" },
  option: { borderBottomColor: colors.line, borderBottomWidth: 1, padding: 12 },
  selectedOption: { backgroundColor: "#f0f3e8" },
  optionName: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  copy: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  chip: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 999, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 9 },
  selectedChip: { backgroundColor: colors.lime, borderColor: colors.lime },
  chipText: { color: colors.ink, fontSize: 12, fontWeight: "700" },
  selectedChipText: { color: colors.ink },
  policyNotice: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 15, borderWidth: 1, marginTop: 24, padding: 14 },
  policyTitle: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  policyLinks: { flexDirection: "row", gap: 18, marginTop: 12 },
  policyLink: { color: colors.green, fontSize: 13, fontWeight: "800" },
  policyBody: { borderTopColor: colors.line, borderTopWidth: 1, marginTop: 14, paddingTop: 12 },
  policyPoint: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 8 },
  consent: { alignItems: "center", flexDirection: "row", gap: 11, marginTop: 17 },
  checkbox: { alignItems: "center", borderColor: colors.line, borderRadius: 6, borderWidth: 1, height: 22, justifyContent: "center", width: 22 },
  checkedBox: { backgroundColor: colors.lime, borderColor: colors.ink },
  checkmark: { color: colors.ink, fontSize: 14, fontWeight: "900" },
  consentText: { color: colors.ink, flex: 1, fontSize: 12, lineHeight: 18 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19, marginTop: 14 },
  submit: { alignItems: "center", backgroundColor: colors.lime, borderRadius: 14, justifyContent: "center", marginTop: 18, minHeight: 52 },
  submitText: { color: colors.ink, fontSize: 15, fontWeight: "800" },
  disabled: { opacity: 0.55 },
  retry: { alignSelf: "center", padding: 14 },
  retryText: { color: colors.green, fontSize: 13, fontWeight: "700" },
  footer: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 8, textAlign: "center" },
});
