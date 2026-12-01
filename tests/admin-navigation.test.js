import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const admin = await readFile(new URL("../src/admin-access.js", import.meta.url), "utf8");
const main = await readFile(new URL("../src/main.js", import.meta.url), "utf8");
const auth = await readFile(new URL("../src/auth.js", import.meta.url), "utf8");
const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const design = await readFile(new URL("../design-system.css", import.meta.url), "utf8");

test("admin portal has a declared navigation registry", () => {
  assert.match(admin, /const P\s*=\s*\{/);
  for (const page of ["overview", "orders", "chats", "live", "finance", "influencers", "analytics", "support", "staff", "fraud", "applications", "merchants", "customers", "products", "campuses", "universities", "referrals", "audit", "settings"]) {
    assert.match(admin, new RegExp(page + ":\\["));
  }
});

test("admin dashboard path dispatches to the private portal", () => {
  assert.match(main, /window\.location\.pathname\.startsWith\("\/admin"\)/);
  assert.match(main, /startAdminPortal\(\)/);
  assert.match(admin, /location\.assign\("\/admin\/dashboard"\)/);
  assert.match(admin, /eq\("role","admin"\)\.eq\("status","approved"\)/);
  assert.match(admin, /document\.getElementById\("app"\)\.innerHTML/);
});

test("normal client authentication does not expose the admin login entry", () => {
  assert.doesNotMatch(auth, /auth-admin-entry|href="\/admin\/login"/);
  assert.match(main, /window\.location\.pathname\.startsWith\("\/admin"\)/);
});

test("authentication visual combines local campus photos with accurate attribution", () => {
  assert.match(design, /francis-odeyemi-campus\.jpg/);
  assert.match(auth, /uniport-campus-library\.jpg/);
  assert.match(auth, /Photo by Francis Odeyemi · Unsplash/);
  assert.match(auth, /Donald E\. U\. Ekong Library/);
  assert.match(auth, /CC0/);
});

test("Google sign-in keeps the real Supabase OAuth flow and a first-party provider button", () => {
  assert.match(auth, /class="auth-google" type="button" data-action="google"/);
  assert.match(auth, /provider: "google"/);
  assert.match(auth, /Continue with Google/);
  assert.doesNotMatch(auth, /Continue with Google<\/span><span aria-hidden="true">↗/);
});

test("normal customer application does not expose a public admin portal link", () => {
  assert.doesNotMatch(app, /admin-portal-link|href="\/admin\/login"/);
});
