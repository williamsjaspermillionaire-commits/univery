import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const cronPath = fileURLToPath(new URL("../api/cron/purge-rider-application-documents.js", import.meta.url));
const bucket = "rider-application-documents";
const secret = "local-test-cron-secret-that-is-long-enough";
const applicationId = "22222222-2222-4222-8222-222222222222";
const documentPath = "11111111-1111-4111-8111-111111111111/" + applicationId + "/identity-33333333-3333-4333-8333-333333333333.jpg";

function setupHandler(t, fetchMock) {
  const saved = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    CRON_SECRET: process.env.CRON_SECRET,
    fetch: globalThis.fetch
  };
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "server-only-test-key";
  process.env.CRON_SECRET = secret;
  globalThis.fetch = fetchMock;
  delete require.cache[cronPath];
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (key === "fetch") globalThis.fetch = value;
      else if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    delete require.cache[cronPath];
  });
  return require(cronPath);
}

function response() {
  return {
    statusCode: 0,
    headers: {},
    body: "",
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name] = value; },
    end(body) { this.body = body; }
  };
}

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() { return JSON.stringify(body); }
  };
}

test("rider document cleanup rejects unauthorized requests before network access", async (t) => {
  let fetchCount = 0;
  const handler = setupHandler(t, async () => { fetchCount++; throw new Error("unexpected network request"); });
  const res = response();

  await handler({ method: "GET", headers: { authorization: "Bearer wrong" } }, res);

  assert.equal(res.statusCode, 401);
  assert.equal(fetchCount, 0);
});

test("rider cleanup deletes only validated private objects and finalizes retention metadata", async (t) => {
  const calls = [];
  const handler = setupHandler(t, async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/rpc/list_expired_rider_application_documents")) {
      return jsonResponse([{ application_id: applicationId, document_kind: "identity", object_path: documentPath, object_exists: true }]);
    }
    if (url.endsWith("/storage/v1/object/" + bucket)) return jsonResponse([{ name: documentPath }]);
    if (url.endsWith("/rpc/finalize_expired_rider_application_document")) return jsonResponse(true);
    throw new Error("Unexpected request URL: " + url);
  });
  const res = response();

  await handler({ method: "GET", headers: { authorization: "Bearer " + secret } }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { deleted: 1 });
  assert.deepEqual(calls.map((call) => call.options.method), ["POST", "DELETE", "POST"]);
  assert.deepEqual(JSON.parse(calls[1].options.body), { prefixes: [documentPath] });
  assert.deepEqual(JSON.parse(calls[2].options.body), {
    p_application_id: applicationId,
    p_document_kind: "identity",
    p_object_path: documentPath
  });
  assert.equal(calls[1].options.headers.Authorization, "Bearer server-only-test-key");
});

test("rider cleanup rejects a document-kind/path mismatch before deletion", async (t) => {
  let fetchCount = 0;
  const handler = setupHandler(t, async () => {
    fetchCount++;
    return jsonResponse([{ application_id: applicationId, document_kind: "face", object_path: documentPath, object_exists: true }]);
  });
  const res = response();
  const originalError = console.error;
  console.error = () => {};
  t.after(() => { console.error = originalError; });

  await handler({ method: "GET", headers: { authorization: "Bearer " + secret } }, res);

  assert.equal(res.statusCode, 500);
  assert.equal(fetchCount, 1);
});
