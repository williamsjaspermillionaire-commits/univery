import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const cronPath = fileURLToPath(new URL("../api/cron/purge-merchant-identity-documents.js", import.meta.url));
const bucket = "merchant-verification-documents";
const secret = "local-test-cron-secret-that-is-long-enough";
const documentPath = "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.pdf";
const applicationId = "44444444-4444-4444-8444-444444444444";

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

test("merchant ID application requires consent and private, reviewer-scoped verification", async () => {
  const [workspace, admin, app, identity, migration, vercel] = await Promise.all([
    readFile(new URL("../src/partner-workspaces.js", import.meta.url), "utf8"),
    readFile(new URL("../src/admin-access.js", import.meta.url), "utf8"),
    readFile(new URL("../app.js", import.meta.url), "utf8"),
    readFile(new URL("../src/services/identity.js", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/20261203140000_merchant_identity_document_verification.sql", import.meta.url), "utf8"),
    readFile(new URL("../vercel.json", import.meta.url), "utf8")
  ]);
  const config = JSON.parse(vercel);

  assert.match(workspace, /"Identity","Images","Plan"/);
  assert.match(workspace, /identity_document_consent/);
  assert.match(workspace, /storage\.from\("merchant-verification-documents"\)\.upload/);
  assert.match(workspace, /attach_merchant_identity_document/);
  assert.match(app, /Upload required ID/);
  assert.match(app, /Verification setup unavailable/);
  assert.match(identity, /identity_document_path/);
  assert.match(identity, /isMissingMerchantIdentitySchema/);
  assert.match(admin, /createSignedUrl\(application\.identity_document_path,60\)/);
  assert.match(admin, /Merchant approvals are blocked until the merchant identity verification database migration is applied/);
  assert.match(admin, /admin_verify_merchant_identity_document/);
  assert.match(migration, /public = false/);
  assert.match(migration, /A consented merchant identity document must be verified before approval/);
  assert.match(migration, /if new\.status = 'approved'::public\.role_application_status\s+and old\.status is distinct from new\.status then/);
  assert.match(migration, /Consent to private identity document processing is required/);
  assert.match(migration, /create or replace function public\.attach_merchant_identity_document/);
  assert.match(migration, /interval '30 days'/);
  assert.match(migration, /merchant_identity_documents_restrict_anon/);
  assert.ok(config.crons.some((cron) => cron.path === "/api/cron/purge-merchant-identity-documents"));
});

test("ID cleanup rejects requests without the configured cron secret before network access", async (t) => {
  let fetchCount = 0;
  const handler = setupHandler(t, async () => { fetchCount++; throw new Error("unexpected network request"); });
  const res = response();

  await handler({ method: "GET", headers: { authorization: "Bearer wrong" } }, res);

  assert.equal(res.statusCode, 401);
  assert.equal(fetchCount, 0);
});

test("ID cleanup deletes due private files and clears decision records", async (t) => {
  const calls = [];
  const handler = setupHandler(t, async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/rpc/list_expired_merchant_identity_documents")) {
      return jsonResponse([{ application_id: applicationId, object_path: documentPath, object_exists: true }]);
    }
    if (url.endsWith("/storage/v1/object/" + bucket)) return jsonResponse([{ name: documentPath }]);
    if (url.endsWith("/rpc/finalize_expired_merchant_identity_document")) return jsonResponse(true);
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
    p_object_path: documentPath
  });
  assert.equal(calls[1].options.headers.Authorization, "Bearer server-only-test-key");
});

test("ID cleanup finalizes an already-removed object without retrying its storage delete", async (t) => {
  const calls = [];
  const handler = setupHandler(t, async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/rpc/list_expired_merchant_identity_documents")) {
      return jsonResponse([{ application_id: applicationId, object_path: documentPath, object_exists: false }]);
    }
    if (url.endsWith("/rpc/finalize_expired_merchant_identity_document")) return jsonResponse(true);
    throw new Error("Unexpected request URL: " + url);
  });
  const res = response();

  await handler({ method: "GET", headers: { authorization: "Bearer " + secret } }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls.map((call) => call.url.split("/").pop()), [
    "list_expired_merchant_identity_documents",
    "finalize_expired_merchant_identity_document"
  ]);
});

test("ID cleanup does not finalize metadata after storage deletion fails", async (t) => {
  const calls = [];
  const handler = setupHandler(t, async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/rpc/list_expired_merchant_identity_documents")) {
      return jsonResponse([{ application_id: applicationId, object_path: documentPath, object_exists: true }]);
    }
    if (url.endsWith("/storage/v1/object/" + bucket)) return jsonResponse({ message: "storage unavailable" }, 503);
    throw new Error("Unexpected request URL: " + url);
  });
  const res = response();
  const originalError = console.error;
  console.error = () => {};
  t.after(() => { console.error = originalError; });

  await handler({ method: "GET", headers: { authorization: "Bearer " + secret } }, res);

  assert.equal(res.statusCode, 500);
  assert.equal(calls.length, 2);
});
