import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const admin = await readFile(new URL("../src/admin-access.js", import.meta.url), "utf8");
const main = await readFile(new URL("../src/main.js", import.meta.url), "utf8");
const auth = await readFile(new URL("../src/auth.js", import.meta.url), "utf8");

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
