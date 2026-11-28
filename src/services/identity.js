export async function getCampusOptions(supabase) {
  const [universitiesResult, campusesResult] = await Promise.all([
    supabase.from("universities").select("id,name").eq("is_active", true).order("name"),
    supabase.from("campuses").select("id,university_id,name").eq("is_active", true).order("name")
  ]);
  if (universitiesResult.error) throw universitiesResult.error;
  if (campusesResult.error) throw campusesResult.error;

  const universities = new Map(universitiesResult.data.map((item) => [item.id, item.name]));
  return campusesResult.data.map((campus) => ({
    ...campus,
    universityName: universities.get(campus.university_id) || "University"
  }));
}

export async function getIdentity(supabase, user) {
  const [profileResult, rolesResult, applicationsResult] = await Promise.all([
    supabase.from("profiles")
      .select("id,full_name,phone,university_id,campus_id,avatar_path")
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
  if (!profileResult.data) throw new Error("Your profile is not ready yet. The Phase A Supabase migration must be applied first.");

  const profile = profileResult.data;
  const [universityResult, campusResult] = await Promise.all([
    supabase.from("universities").select("name").eq("id", profile.university_id).maybeSingle(),
    supabase.from("campuses").select("name").eq("id", profile.campus_id).maybeSingle()
  ]);
  if (universityResult.error) throw universityResult.error;
  if (campusResult.error) throw campusResult.error;

  return {
    user,
    profile,
    roles: rolesResult.data.map((item) => item.role),
    applications: applicationsResult.data,
    campusLabel: universityResult.data && campusResult.data
      ? universityResult.data.name + " · " + campusResult.data.name
      : "Campus not available"
  };
}

export async function applyForRole(supabase, role, identity) {
  if (!["merchant", "rider", "influencer"].includes(role)) {
    throw new Error("That role cannot be requested.");
  }
  const { error } = await supabase.from("role_applications").insert({
    role,
    university_id: identity.profile.university_id,
    campus_id: identity.profile.campus_id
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
