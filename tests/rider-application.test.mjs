import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  submitRiderApplication,
  validateRiderApplication
} from "../src/services/roles/rider-application.mjs";

const userId = "11111111-1111-4111-8111-111111111111";
const applicationId = "22222222-2222-4222-8222-222222222222";
const identity = {
  user: { id: userId },
  onboarding: { completed: true },
  profile: { university_id: "university-1", campus_id: "campus-1" },
  riderApplicationAvailable: true
};
const details = {
  full_name: "Rider Applicant",
  phone: "+2348012345678",
  whatsapp_phone: "+2348012345678",
  whatsapp_same: true,
  emergency_contact_name: "Trusted Contact",
  emergency_contact_phone: "+2348023456789",
  vehicle_type: "motorcycle",
  vehicle_brand_model: "Bajaj Boxer",
  vehicle_color: "Black",
  vehicle_plate: "RIV 123 AB"
};
const paths = {
  identityDocumentPath: userId + "/" + applicationId + "/identity-33333333-3333-4333-8333-333333333333.jpg",
  facePhotoPath: userId + "/" + applicationId + "/face-44444444-4444-4444-8444-444444444444.png",
  vehiclePhotoPath: userId + "/" + applicationId + "/vehicle-55555555-5555-4555-8555-555555555555.webp"
};
const payload = {
  identity,
  applicationId,
  details,
  identityDocumentType: "student_id",
  ...paths,
  consent: true
};

test("rider application requires verified schema, consent, valid details, and distinct private upload paths", () => {
  assert.doesNotThrow(() => validateRiderApplication(payload));
  assert.throws(
    () => validateRiderApplication({ ...payload, consent: false }),
    /Consent is required/
  );
  assert.throws(
    () => validateRiderApplication({
      ...payload,
      details: { ...details, emergency_contact_name: "" }
    }),
    /emergency contact name/
  );
  assert.throws(
    () => validateRiderApplication({
      ...payload,
      details: { ...details, emergency_contact_phone: "not-a-phone" }
    }),
    /emergency contact number/
  );
  assert.throws(
    () => validateRiderApplication({ ...payload, identityDocumentPath: "public/id.jpg" }),
    /Upload your ID/
  );
  assert.throws(
    () => validateRiderApplication({
      ...payload,
      facePhotoPath: "99999999-9999-4999-8999-999999999999/" + applicationId + "/face-44444444-4444-4444-8444-444444444444.png"
    }),
    /Upload your ID/
  );
  assert.throws(
    () => validateRiderApplication({
      ...payload,
      identity: { ...identity, riderApplicationAvailable: false }
    }),
    /migration/
  );
});

test("rider application submits only through the dedicated secure RPC", async () => {
  let call;
  const supabase = {
    async rpc(name, args) {
      call = { name, args };
      return { data: applicationId, error: null };
    }
  };

  const result = await submitRiderApplication(supabase, payload);

  assert.equal(result, applicationId);
  assert.equal(call.name, "submit_rider_application");
  assert.equal(call.args.p_application_id, applicationId);
  assert.deepEqual(call.args.p_application_details, details);
  assert.equal(call.args.p_identity_document_path, paths.identityDocumentPath);
  assert.equal(call.args.p_face_photo_path, paths.facePhotoPath);
  assert.equal(call.args.p_vehicle_photo_path, paths.vehiclePhotoPath);
  assert.equal(call.args.p_consent, true);
  assert.equal(Object.hasOwn(call.args, "p_applicant_note"), false);
});

test("rider application surfaces RPC errors without success-shaped fallback", async () => {
  const supabase = {
    async rpc() {
      return { data: null, error: new Error("rider verification migration is missing") };
    }
  };
  await assert.rejects(submitRiderApplication(supabase, payload), /migration is missing/);
});

test("rider wizard, reviewer actions, private schema, and retention are connected", async () => {
  const [workspace, service, admin, migration, vercel] = await Promise.all([
    readFile(new URL("../src/partner-workspaces.js", import.meta.url), "utf8"),
    readFile(new URL("../src/services/roles/rider-application.mjs", import.meta.url), "utf8"),
    readFile(new URL("../src/admin-access.js", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/20261203152100_rider_application_verification.sql", import.meta.url), "utf8"),
    readFile(new URL("../vercel.json", import.meta.url), "utf8")
  ]);
  const config = JSON.parse(vercel);

  assert.match(workspace, /const riderApplicationSteps=\["About you","Your ID","Your vehicle","Photos","Check & send"\]/);
  assert.match(workspace, /rider-application-documents"\)\.upload/);
  assert.match(service, /submit_rider_application/);
  assert.doesNotMatch(workspace, /from\("rider_profiles"\)\.upsert/);
  assert.match(workspace, /Cover the digits, but keep your name and face readable/);
  assert.match(workspace, /emergency_contact_name/);
  assert.match(admin, /admin_verify_rider_application_documents/);
  assert.match(admin, /rider-application-documents"\)\.createSignedUrl/);
  assert.match(migration, /values \(\s*'rider-application-documents',\s*'rider-application-documents',\s*false/s);
  assert.match(migration, /A consented rider ID, face, and vehicle photo must be verified before approval/);
  assert.match(migration, /'emergency_contact_name', v_emergency_contact_name/);
  assert.match(migration, /'emergency_contact_phone', v_emergency_contact_phone/);
  assert.match(migration, /emergency_contact_name = excluded\.emergency_contact_name/);
  assert.match(migration, /emergency_contact_phone = excluded\.emergency_contact_phone/);
  assert.match(migration, /interval '30 days'/);
  assert.match(migration, /create or replace function public\.list_expired_rider_application_documents/);
  const publicView = migration.split("create or replace view public.rider_public_profiles")[1]?.split("create or replace function public.list_expired_rider_application_documents")[0] || "";
  assert.match(publicView, /vehicle_make_model/);
  assert.match(publicView, /vehicle_color/);
  assert.doesNotMatch(publicView, /vehicle_plate|whatsapp_phone|rider_identity_document_path|rider_face_photo_path/);
  assert.ok(config.crons.some((cron) => cron.path === "/api/cron/purge-rider-application-documents"));
});
