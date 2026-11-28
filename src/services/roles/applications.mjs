const APPLICATION_ROLES = Object.freeze(["merchant", "rider", "influencer"]);
const APPLICATION_STATUSES = Object.freeze(["pending", "approved", "rejected"]);
const MAX_APPLICANT_NOTE_LENGTH = 1200;

/**
 * Fields for future role-specific forms. The current Phase A database only
 * persists a role, campus, status, and optional applicant note. These
 * descriptors must not be treated as proof that sensitive fields can be
 * stored safely yet.
 */
export const ROLE_APPLICATION_FIELDS = Object.freeze({
  merchant: Object.freeze([
    "ownerName", "businessName", "businessDescription", "businessType",
    "businessAddress", "contactPhone", "logoPath", "photoPaths",
    "operatingHours", "termsAccepted"
  ]),
  rider: Object.freeze([
    "fullName", "phone", "address", "profilePhotoPath",
    "governmentIdPath", "riderPhotoPath", "vehicleType", "vehicleDetails",
    "licenseInformation", "emergencyContact", "availability", "deliveryZones",
    "termsAccepted"
  ]),
  influencer: Object.freeze([
    "socialProfiles", "audienceSize", "contentCategory",
    "applicationStatement", "portfolioUrl", "termsAccepted"
  ])
});

export class RoleApplicationError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "RoleApplicationError";
    this.code = code;
  }
}

export function isApplicationRole(role) {
  return APPLICATION_ROLES.includes(role);
}

export function isSupportedApplicationStatus(status) {
  return APPLICATION_STATUSES.includes(status);
}

export function validateBasicApplication({ role, identity, applicantNote = "" } = {}) {
  const errors = {};
  if (!isApplicationRole(role)) errors.role = "Choose merchant, rider, or influencer.";
  if (!identity?.user?.id) errors.user = "Sign in before applying.";
  if (identity?.onboarding?.completed !== true) errors.onboarding = "Complete customer onboarding before applying.";
  if (!identity?.profile?.university_id || !identity?.profile?.campus_id) {
    errors.campus = "Choose an active university and campus before applying.";
  }
  if (typeof applicantNote !== "string") {
    errors.applicantNote = "The application note must be text.";
  } else if (applicantNote.trim().length > MAX_APPLICANT_NOTE_LENGTH) {
    errors.applicantNote = "Application notes must be 1,200 characters or fewer.";
  }
  return errors;
}

/**
 * Submit the schema currently supported by Phase A.
 * The user id is deliberately omitted: the database default and RLS policy
 * derive ownership from auth.uid().
 */
export async function submitBasicRoleApplication(supabase, {
  role,
  identity,
  applicantNote = ""
} = {}) {
  const errors = validateBasicApplication({ role, identity, applicantNote });
  if (Object.keys(errors).length) {
    throw new RoleApplicationError(Object.values(errors)[0], "INVALID_APPLICATION");
  }
  if (!supabase || typeof supabase.from !== "function") {
    throw new RoleApplicationError("UNIVERY applications are unavailable right now.", "SUPABASE_UNAVAILABLE");
  }

  const payload = {
    role,
    university_id: identity.profile.university_id,
    campus_id: identity.profile.campus_id,
    applicant_note: applicantNote.trim() || null
  };
  const { data, error } = await supabase
    .from("role_applications")
    .insert(payload)
    .select("id,role,status,created_at")
    .single();

  if (error) throw error;
  return data;
}

/**
 * Specialized merchant/rider/influencer records need role-specific tables,
 * private document storage, and review states that Phase A does not provide.
 * Fail closed instead of squeezing personal or identity data into a note.
 */
export function assertSpecializedApplicationBackend(role) {
  if (!isApplicationRole(role)) {
    throw new RoleApplicationError("That role cannot be requested.", "INVALID_ROLE");
  }
  throw new RoleApplicationError(
    "Detailed merchant, rider, and influencer applications are not available yet. The current database only supports a basic campus role request; detailed forms require a reviewed backend migration and private document storage.",
    "ROLE_APPLICATION_SCHEMA_REQUIRED"
  );
}

export function applicationStatusLabel(status) {
  if (!isSupportedApplicationStatus(status)) return "Unknown status";
  return ({ pending: "Under review", approved: "Approved", rejected: "Rejected" })[status];
}
