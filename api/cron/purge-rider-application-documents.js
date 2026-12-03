const crypto = require("node:crypto");

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const CRON_SECRET = process.env.CRON_SECRET || "";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DOCUMENT_PATH_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/(identity|face|vehicle)-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|jpeg|png|webp)$/i;
const DOCUMENT_KINDS = new Set(["identity", "face", "vehicle"]);
const BUCKET = "rider-application-documents";

function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

function isAuthorized(req) {
  const token = String(req.headers.authorization || "").match(/^Bearer\s+(.+)$/i)?.[1] || "";
  if (!token || token.length !== CRON_SECRET.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(CRON_SECRET));
}

async function requestJson(url, options) {
  const response = await fetch(url, options);
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!response.ok) {
    const error = new Error(body?.message || body?.error || "Rider document cleanup request failed.");
    error.status = response.status;
    throw error;
  }
  return body;
}

module.exports = async function purgeRiderApplicationDocuments(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed." });
  if (!SUPABASE_URL || !SERVICE_KEY || CRON_SECRET.length < 32) {
    return json(res, 503, { error: "Rider document cleanup is not configured." });
  }
  if (!isAuthorized(req)) return json(res, 401, { error: "Unauthorized." });

  const headers = {
    apikey: SERVICE_KEY,
    Authorization: "Bearer " + SERVICE_KEY,
    "Content-Type": "application/json"
  };

  try {
    const pending = await requestJson(SUPABASE_URL + "/rest/v1/rpc/list_expired_rider_application_documents", {
      method: "POST",
      headers,
      body: "{}"
    });
    if (!Array.isArray(pending)) throw new Error("Rider document cleanup returned an invalid result.");

    for (const item of pending) {
      if (!item
        || !DOCUMENT_KINDS.has(String(item.document_kind || ""))
        || !DOCUMENT_PATH_PATTERN.test(String(item.object_path || ""))
        || !String(item.object_path || "").split("/").pop().startsWith(String(item.document_kind || "") + "-")
        || typeof item.object_exists !== "boolean"
        || (item.application_id !== null && !UUID_PATTERN.test(String(item.application_id || "")))) {
        throw new Error("Rider document cleanup returned an invalid object path.");
      }
    }

    const processItem = async (item) => {
      if (item.object_exists) {
        await requestJson(SUPABASE_URL + "/storage/v1/object/" + BUCKET, {
          method: "DELETE",
          headers,
          body: JSON.stringify({ prefixes: [item.object_path] })
        });
      }
      if (item.application_id) {
        await requestJson(SUPABASE_URL + "/rest/v1/rpc/finalize_expired_rider_application_document", {
          method: "POST",
          headers,
          body: JSON.stringify({
            p_application_id: item.application_id,
            p_document_kind: item.document_kind,
            p_object_path: item.object_path
          })
        });
      }
    };

    for (let offset = 0; offset < pending.length; offset += 10) {
      const batch = pending.slice(offset, offset + 10);
      const results = await Promise.allSettled(batch.map(processItem));
      const failure = results.find((result) => result.status === "rejected");
      if (failure) throw failure.reason;
    }

    return json(res, 200, { deleted: pending.length });
  } catch (error) {
    console.error("Rider application document cleanup failed:", error.message);
    return json(res, 500, { error: "Rider document cleanup failed. Check server logs and retry." });
  }
};
