const crypto = require("node:crypto");

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
const PUBLIC_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || "";
const CLOUDINARY_CLOUD = process.env.CLOUDINARY_CLOUD_NAME || "";
const CLOUDINARY_KEY = process.env.CLOUDINARY_API_KEY || "";
const CLOUDINARY_SECRET = process.env.CLOUDINARY_API_SECRET || "";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

module.exports = async function cloudinaryStoreImageSignature(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!SUPABASE_URL || !PUBLIC_KEY || !CLOUDINARY_CLOUD || !CLOUDINARY_KEY || !CLOUDINARY_SECRET) {
    return json(res, 503, { error: "Store image upload is not configured yet." });
  }

  try {
    const token = String(req.headers.authorization || "").match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return json(res, 401, { error: "Sign in to upload store images." });

    const auth = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: PUBLIC_KEY, Authorization: "Bearer " + token }
    });
    const user = await auth.json().catch(() => null);
    if (!auth.ok || !UUID_PATTERN.test(String(user?.id || ""))) {
      return json(res, 401, { error: "Your session expired. Sign in again." });
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const assetType = String(body.assetType || "");
    const businessId = String(body.businessId || "");
    const draftId = String(body.draftId || "");
    if (!["logo", "cover"].includes(assetType)) {
      return json(res, 400, { error: "Choose a store logo or cover image." });
    }
    if (Boolean(businessId) === Boolean(draftId)) {
      return json(res, 400, { error: "Choose either a merchant store or an application upload." });
    }

    let folder;
    if (businessId) {
      if (!UUID_PATTERN.test(businessId)) return json(res, 400, { error: "Invalid merchant business." });
      const businessResponse = await fetch(
        SUPABASE_URL + "/rest/v1/merchant_businesses?select=id,owner_id,status&id=eq." +
          encodeURIComponent(businessId) + "&owner_id=eq." + encodeURIComponent(user.id) + "&limit=1",
        { headers: { apikey: PUBLIC_KEY, Authorization: "Bearer " + token } }
      );
      const businesses = await businessResponse.json().catch(() => []);
      if (!businessResponse.ok || !businesses?.[0]) {
        return json(res, 403, { error: "You do not own this merchant store." });
      }
      if (businesses[0].status === "suspended") {
        return json(res, 403, { error: "Suspended stores cannot update store images." });
      }
      folder = "univery/merchant-stores/" + businessId;
    } else {
      if (!UUID_PATTERN.test(draftId)) return json(res, 400, { error: "Invalid application upload." });
      folder = "univery/merchant-applications/" + user.id + "/" + draftId;
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = assetType + "-" + crypto.randomUUID();
    const params = { folder, public_id: publicId, timestamp };
    const signature = crypto.createHash("sha1")
      .update(Object.keys(params).sort().map((key) => key + "=" + params[key]).join("&") + CLOUDINARY_SECRET)
      .digest("hex");

    return json(res, 200, {
      cloudName: CLOUDINARY_CLOUD,
      apiKey: CLOUDINARY_KEY,
      timestamp,
      folder,
      publicId,
      signature
    });
  } catch {
    return json(res, 500, { error: "Could not authorize store image upload." });
  }
};
