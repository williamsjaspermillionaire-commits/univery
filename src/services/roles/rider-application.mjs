const RIDER_ID_TYPES = Object.freeze(["student_id", "nin_slip_or_card", "other_government_id"]);
const RIDER_VEHICLES = Object.freeze(["bicycle", "motorcycle", "campus_shuttle"]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const PHONE_PATTERN = /^\+234[789]\d{9}$/u;
const FILE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|jpeg|png|webp)$/iu;

function isApplicationFilePath(path, userId, applicationId, kind) {
  const prefix = String(userId || "") + "/" + String(applicationId || "") + "/" + kind + "-";
  return typeof path === "string" && path.startsWith(prefix) && FILE_ID_PATTERN.test(path.slice(prefix.length));
}

export function validateRiderApplication({
  identity,
  applicationId,
  details,
  identityDocumentType,
  identityDocumentPath,
  facePhotoPath,
  vehiclePhotoPath,
  consent
} = {}) {
  if (!identity?.user?.id) throw new Error("Sign in before applying as a rider.");
  if (identity.riderApplicationAvailable === false) {
    throw new Error("Secure rider verification is not available yet. Ask an administrator to apply the rider verification database migration.");
  }
  if (identity.onboarding?.completed !== true
    || !identity.profile?.university_id
    || !identity.profile?.campus_id) {
    throw new Error("Complete your campus profile before applying as a rider.");
  }
  if (!UUID_PATTERN.test(String(applicationId || ""))) {
    throw new Error("Your application could not be identified. Close the form and try again.");
  }
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    throw new Error("Complete the rider application details.");
  }
  if (String(details.full_name || "").trim().length < 2
    || String(details.full_name || "").trim().length > 120) {
    throw new Error("Enter your full name as it appears on your ID.");
  }
  if (String(details.emergency_contact_name || "").trim().length < 2
    || String(details.emergency_contact_name || "").trim().length > 120) {
    throw new Error("Enter an emergency contact name.");
  }
  if (!PHONE_PATTERN.test(String(details.emergency_contact_phone || ""))) {
    throw new Error("Enter a valid Nigerian emergency contact number.");
  }
  if (!PHONE_PATTERN.test(String(details.phone || ""))) {
    throw new Error("Enter a valid Nigerian mobile number.");
  }
  if (!PHONE_PATTERN.test(String(details.whatsapp_phone || ""))) {
    throw new Error("Enter a valid WhatsApp number.");
  }
  if (typeof details.whatsapp_same !== "boolean") {
    throw new Error("Choose whether your WhatsApp number is the same as your phone number.");
  }
  if (details.whatsapp_same === true && details.whatsapp_phone !== details.phone) {
    throw new Error("Use the same phone number for WhatsApp or enter a separate WhatsApp number.");
  }
  if (!RIDER_VEHICLES.includes(details.vehicle_type)) {
    throw new Error("Choose bicycle, dispatch motorcycle, or campus shuttle.");
  }
  if (String(details.vehicle_brand_model || "").trim().length < 2
    || String(details.vehicle_brand_model || "").trim().length > 120) {
    throw new Error("Enter your vehicle brand and model.");
  }
  if (String(details.vehicle_color || "").trim().length < 2
    || String(details.vehicle_color || "").trim().length > 60) {
    throw new Error("Enter your vehicle colour.");
  }
  if (String(details.vehicle_plate || "").length > 20) {
    throw new Error("Vehicle plate numbers must be 20 characters or fewer.");
  }
  if (!RIDER_ID_TYPES.includes(identityDocumentType)) {
    throw new Error("Choose a supported ID type.");
  }
  if (!isApplicationFilePath(identityDocumentPath, identity.user.id, applicationId, "identity")
    || !isApplicationFilePath(facePhotoPath, identity.user.id, applicationId, "face")
    || !isApplicationFilePath(vehiclePhotoPath, identity.user.id, applicationId, "vehicle")
    || new Set([identityDocumentPath, facePhotoPath, vehiclePhotoPath]).size !== 3) {
    throw new Error("Upload your ID, face photo, and vehicle photo before submitting.");
  }
  if (consent !== true) throw new Error("Consent is required before submitting your rider application.");
}

export async function submitRiderApplication(supabase, payload) {
  validateRiderApplication(payload);
  if (!supabase || typeof supabase.rpc !== "function") {
    throw new Error("Rider applications are unavailable right now.");
  }
  const { data, error } = await supabase.rpc("submit_rider_application", {
    p_application_id: payload.applicationId,
    p_application_details: payload.details,
    p_identity_document_type: payload.identityDocumentType,
    p_identity_document_path: payload.identityDocumentPath,
    p_face_photo_path: payload.facePhotoPath,
    p_vehicle_photo_path: payload.vehiclePhotoPath,
    p_consent: payload.consent
  });
  if (error) throw error;
  if (data !== payload.applicationId) {
    throw new Error("The rider application was not confirmed by the server.");
  }
  return data;
}
