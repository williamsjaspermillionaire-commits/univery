export function normalizeNigerianPhone(value) {
  const compact = String(value || "").trim().replace(/[\s().-]/gu, "");
  let national;
  if (/^\+234[789]\d{9}$/u.test(compact)) national = compact.slice(4);
  else if (/^234[789]\d{9}$/u.test(compact)) national = compact.slice(3);
  else if (/^0[789]\d{9}$/u.test(compact)) national = compact.slice(1);
  else if (/^[789]\d{9}$/u.test(compact)) national = compact;
  else return "";
  return "+234" + national;
}

export function safeRedirectTarget(candidate, origin) {
  if (typeof candidate !== "string" || !candidate.startsWith("/") || candidate.startsWith("//") || candidate.includes("\\")) return "";
  try {
    const base = new URL(origin);
    const destination = new URL(candidate, base);
    if (destination.origin !== base.origin || destination.username || destination.password) return "";
    return destination.pathname + destination.search + destination.hash;
  } catch {
    return "";
  }
}

export async function getCampusOptions(supabase) {
  const [universitiesResult, campusesResult] = await Promise.all([
    supabase.from("universities").select("id,name").eq("is_active", true).order("name"),
    supabase.from("campuses").select("id,university_id,name,campus_type").eq("is_active", true).order("name")
  ]);
  if (universitiesResult.error) throw universitiesResult.error;
  if (campusesResult.error) throw campusesResult.error;

  const universities = new Map(universitiesResult.data.map((item) => [item.id, item.name]));
  return campusesResult.data.map((campus) => ({
    ...campus,
    universityName: universities.get(campus.university_id) || "University"
  }));
}

export function isMissingMerchantIdentitySchema(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "");
  return ["42703", "PGRST204"].includes(code)
    && /\bidentity_(?:document_(?:path|type|delete_after|deleted_at)|applicant_name|verified_(?:at|by)|consent_(?:at|version))\b/iu.test(message);
}

export function isMissingRiderApplicationSchema(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "");
  return ["42703", "PGRST204"].includes(code)
    && /\bvehicle_(?:make_model|color)|rider_(?:identity_document_(?:path|type)|face_photo_path|vehicle_photo_path|documents_consent_at|verified_(?:at|by)|identity_delete_after|documents_delete_after|identity_deleted_at|documents_deleted_at)\b/iu.test(message);
}

export async function getIdentity(supabase, user) {
  const [profileResult, rolesResult, applicationsResult] = await Promise.all([
    supabase.from("profiles")
      .select("id,full_name,phone,university_id,campus_id,avatar_path,suspended_at,onboarding_step,onboarding_preferences,onboarding_completed_at,terms_version,privacy_version,affiliation_type,matric_number,faculty,department,academic_level")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.from("user_roles")
      .select("role,status")
      .eq("user_id", user.id)
      .eq("status", "approved"),
    supabase.from("role_applications")
      .select("id,role,status,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
  ]);
  if (profileResult.error) throw profileResult.error;
  if (rolesResult.error) throw rolesResult.error;
  if (applicationsResult.error) throw applicationsResult.error;

  let applications = applicationsResult.data || [];
  let identityVerificationAvailable = true;
  let riderApplicationAvailable = true;
  const [merchantDocumentsResult, riderDocumentsResult] = await Promise.all([
    supabase.from("role_applications")
      .select("id,identity_document_path,identity_document_type,identity_applicant_name,identity_consent_at,identity_consent_version,identity_verified_at,identity_verified_by,identity_document_delete_after,identity_document_deleted_at")
      .eq("user_id", user.id),
    supabase.from("role_applications")
      .select("id,rider_identity_document_path,rider_identity_document_type,rider_face_photo_path,rider_vehicle_photo_path,rider_verified_at,rider_verified_by,rider_identity_delete_after,rider_documents_delete_after,rider_identity_deleted_at,rider_documents_deleted_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
  ]);
  if (merchantDocumentsResult.error) {
    if (!isMissingMerchantIdentitySchema(merchantDocumentsResult.error)) throw merchantDocumentsResult.error;
    identityVerificationAvailable = false;
  }
  if (riderDocumentsResult.error) {
    if (!isMissingRiderApplicationSchema(riderDocumentsResult.error)) throw riderDocumentsResult.error;
    riderApplicationAvailable = false;
  }
  const merchantDocuments = new Map((merchantDocumentsResult.data || []).map((application) => [application.id, application]));
  const riderDocuments = new Map((riderDocumentsResult.data || []).map((application) => [application.id, application]));
  applications = applications.map((application) => ({
    ...application,
    ...(merchantDocuments.get(application.id) || {}),
    ...(riderDocuments.get(application.id) || {})
  }));
  if (!profileResult.data) throw new Error("Your profile is not ready yet. Please contact UNIVERY support so we can help finish setting up your account.");

  const profile = profileResult.data;
  const [universityResult, campusResult] = await Promise.all([
    profile.university_id
      ? supabase.from("universities").select("name").eq("id", profile.university_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    profile.campus_id
      ? supabase.from("campuses").select("name").eq("id", profile.campus_id).maybeSingle()
      : Promise.resolve({ data: null, error: null })
  ]);
  if (universityResult.error) throw universityResult.error;
  if (campusResult.error) throw campusResult.error;

  return {
    user,
    profile,
    suspendedAt: profile.suspended_at || null,
    roles: rolesResult.data.map((item) => item.role),
    applications,
    identityVerificationAvailable,
    riderApplicationAvailable,
    onboarding: {
      completed: Boolean(profile.onboarding_completed_at),
      step: profile.onboarding_step || 1,
      preferences: profile.onboarding_preferences || [],
      policiesAccepted: profile.terms_version === "2026-12-05-prelaunch" && profile.privacy_version === "2026-12-05-prelaunch"
    },
    campusLabel: universityResult.data && campusResult.data
      ? universityResult.data.name + " · " + campusResult.data.name
      : "Choose your campus"
  };
}

export async function saveOnboardingProgress(supabase, { step, fullName, phone, campusId, preferences, acceptPolicies, affiliationType, matricNumber, faculty, department, academicLevel }) {
  const normalizedPhone = normalizeNigerianPhone(phone);
  if (!normalizedPhone) throw new Error("Enter a valid Nigerian mobile number, such as 0801 234 5678.");
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!authData.user?.id) throw new Error("Sign in again to save your profile.");
  const { error: phoneError } = await supabase.from("profiles")
    .update({ phone: normalizedPhone })
    .eq("id", authData.user.id);
  if (phoneError) throw phoneError;
  const { error } = await supabase.rpc("save_onboarding_progress", {
    p_step: step,
    p_full_name: fullName,
    p_campus_id: campusId,
    p_preferences: preferences,
    p_accept_policies: acceptPolicies,
    p_affiliation_type: affiliationType,
    p_matric_number: matricNumber,
    p_faculty: faculty,
    p_department: department,
    p_academic_level: academicLevel
  });
  if (error) throw error;
}

export async function applyForRole(supabase, role, identity, details = {}) {
  if (!["merchant", "rider", "influencer"].includes(role)) {
    throw new Error("That role cannot be requested.");
  }
  if (!identity?.profile?.university_id || !identity?.profile?.campus_id) {
    throw new Error("Complete your university and campus profile before applying.");
  }
  const applicantNote = role === "merchant"
    ? "Store: " + String(details.business_name || "").trim()
    : role === "rider"
      ? "Vehicle: " + String(details.vehicle_type || "").trim()
      : null;
  const { error } = await supabase.rpc("submit_role_application", {
    p_role: role,
    p_application_details: details,
    p_applicant_note: applicantNote
  });
  if (error) throw error;
}

export async function reviewRoleApplication(supabase, applicationId, decision, note = null) {
  const { error } = await supabase.rpc("review_role_application", {
    p_application_id: applicationId,
    p_decision: decision,
    p_reviewer_note: note
  });
  if (error) throw error;
}
