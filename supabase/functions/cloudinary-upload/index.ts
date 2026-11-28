import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import {
  cloudinaryFolderFor,
  signCloudinaryParams,
  validateImageUpload
} from "../_shared/cloudinary-upload.mjs";

const ALLOWED_ORIGINS = new Set([
  "https://univery.vercel.app",
  "http://localhost:4173",
  "http://localhost:5173",
  "http://127.0.0.1:4173",
  "http://127.0.0.1:5173"
]);

const MAX_MULTIPART_BYTES = 5 * 1024 * 1024 + 64 * 1024;

function jsonResponse(body: unknown, status: number, origin: string | null) {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
    headers.set("Access-Control-Allow-Headers", "authorization, apikey, content-type, x-client-info");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
}

function getPublishableKey() {
  const direct = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY");
  if (direct) return direct;

  const encoded = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (!encoded) return null;
  try {
    const values = Object.values(JSON.parse(encoded));
    return typeof values[0] === "string" ? values[0] : null;
  } catch {
    return null;
  }
}

async function authorizeUpload(client: ReturnType<typeof createClient>, userId: string, form: FormData) {
  const { data: profile, error: profileError } = await client
    .from("profiles")
    .select("id,suspended_at,onboarding_completed_at,terms_accepted_at,privacy_accepted_at")
    .eq("id", userId)
    .maybeSingle();
  if (profileError || !profile || profile.suspended_at || !profile.onboarding_completed_at ||
      !profile.terms_accepted_at || !profile.privacy_accepted_at) {
    return { ok: false as const, status: 403, message: "Complete account verification and onboarding before uploading." };
  }

  const { data: roleRows, error: rolesError } = await client
    .from("user_roles")
    .select("role,status")
    .eq("user_id", userId)
    .eq("status", "approved");
  if (rolesError || !roleRows) {
    return { ok: false as const, status: 403, message: "This account cannot upload files." };
  }
  const roles = new Set(roleRows.map((row: { role: string }) => row.role));
  const kindValue = form.get("kind");
  if (typeof kindValue !== "string") {
    return { ok: false as const, status: 400, message: "Choose a supported image type." };
  }
  const kind = kindValue;

  if (kind === "avatar" && roles.has("customer")) return { ok: true as const, kind };
  if (kind === "rider-photo" && roles.has("rider")) return { ok: true as const, kind };
  if (kind === "promotion" && roles.has("admin")) return { ok: true as const, kind };

  if (["merchant-logo", "merchant-store", "product-image"].includes(String(kind)) && roles.has("merchant")) {
    const businessId = form.get("business_id");
    if (typeof businessId !== "string") {
      return { ok: false as const, status: 400, message: "A business id is required." };
    }
    const { data: business, error: businessError } = await client
      .from("merchant_businesses")
      .select("id,status")
      .eq("id", businessId)
      .eq("owner_id", userId)
      .maybeSingle();
    if (businessError || !business || business.status !== "approved") {
      return { ok: false as const, status: 403, message: "You do not have upload access for this business." };
    }
    return { ok: true as const, kind, businessId };
  }

  return { ok: false as const, status: 403, message: "This account is not approved to upload this asset type." };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse({ error: "Origin is not allowed." }, 403, null);
  }
  if (request.method === "OPTIONS") return jsonResponse({}, 204, origin);
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405, origin);

  const authorization = request.headers.get("Authorization");
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!match) return jsonResponse({ error: "Sign in to upload an image." }, 401, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = getPublishableKey();
  const cloudName = Deno.env.get("CLOUDINARY_CLOUD_NAME");
  const apiKey = Deno.env.get("CLOUDINARY_API_KEY");
  const apiSecret = Deno.env.get("CLOUDINARY_API_SECRET");
  if (!supabaseUrl || !publishableKey || cloudName !== "ubgfcxf0" || !apiKey || !apiSecret) {
    return jsonResponse({ error: "Image uploads are not configured yet." }, 503, origin);
  }

  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > MAX_MULTIPART_BYTES) {
    return jsonResponse({ error: "Images must be 5 MB or smaller." }, 413, origin);
  }

  let form: FormData;
  try {
    if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("multipart/form-data")) {
      return jsonResponse({ error: "Send the image as multipart form data." }, 415, origin);
    }
    form = await request.formData();
  } catch {
    return jsonResponse({ error: "The upload form could not be read." }, 400, origin);
  }

  const file = form.get("file");
  if (!(file instanceof File)) return jsonResponse({ error: "Choose an image file." }, 400, origin);
  if (file.size > 5 * 1024 * 1024) return jsonResponse({ error: "Images must be 5 MB or smaller." }, 413, origin);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateImageUpload({ declaredMime: file.type.toLowerCase(), bytes });
  if (!validation.ok) {
    const message = validation.reason === "size"
      ? "Images must be 5 MB or smaller."
      : validation.reason === "type"
        ? "Use a JPEG, PNG, or WebP image."
        : "The image file could not be verified.";
    return jsonResponse({ error: message }, validation.reason === "size" ? 413 : 415, origin);
  }

  const supabase = createClient(supabaseUrl, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } }
  });
  let user;
  try {
    const { data, error } = await supabase.auth.getUser(match[1]);
    if (error || !data.user || !data.user.email_confirmed_at) {
      return jsonResponse({ error: "Verify your email before uploading." }, 401, origin);
    }
    user = data.user;
  } catch {
    return jsonResponse({ error: "Your session could not be verified." }, 401, origin);
  }

  const access = await authorizeUpload(supabase, user.id, form);
  if (!access.ok) return jsonResponse({ error: access.message }, access.status, origin);

  let folder: string;
  try {
    folder = cloudinaryFolderFor(access.kind, { userId: user.id, businessId: access.businessId });
  } catch {
    return jsonResponse({ error: "This upload type is not supported." }, 400, origin);
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = crypto.randomUUID();
  const signedParams = { folder, overwrite: "false", public_id: publicId, timestamp: String(timestamp) };
  let signature: string;
  try {
    signature = await signCloudinaryParams(signedParams, apiSecret);
  } catch {
    return jsonResponse({ error: "Image uploads are not configured yet." }, 503, origin);
  }

  const uploadBody = new FormData();
  uploadBody.set("file", new File([bytes], `image.${validation.extension}`, { type: validation.mime }));
  uploadBody.set("api_key", apiKey);
  uploadBody.set("timestamp", String(timestamp));
  uploadBody.set("folder", folder);
  uploadBody.set("public_id", publicId);
  uploadBody.set("overwrite", "false");
  uploadBody.set("signature", signature);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const cloudinaryResponse = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
      method: "POST",
      body: uploadBody,
      signal: controller.signal
    });
    if (!cloudinaryResponse.ok) {
      return jsonResponse({ error: "Cloudinary rejected the image. Try a different file." }, 502, origin);
    }
    const result = await cloudinaryResponse.json();
    const expectedPrefix = `https://res.cloudinary.com/${cloudName}/image/upload/`;
    if (typeof result.secure_url !== "string" || !result.secure_url.startsWith(expectedPrefix) ||
        typeof result.public_id !== "string" || typeof result.format !== "string") {
      return jsonResponse({ error: "Cloudinary returned an invalid upload result." }, 502, origin);
    }
    return jsonResponse({
      asset: {
        kind: access.kind,
        folder,
        publicId: result.public_id,
        secureUrl: result.secure_url,
        format: result.format,
        bytes: result.bytes,
        width: result.width,
        height: result.height
      }
    }, 201, origin);
  } catch {
    return jsonResponse({ error: "The image upload did not complete. Please try again." }, 502, origin);
  } finally {
    clearTimeout(timeout);
  }
});
