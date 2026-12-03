import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const admin = await readFile(new URL("../src/admin-access.js", import.meta.url), "utf8");
const main = await readFile(new URL("../src/main.js", import.meta.url), "utf8");
const auth = await readFile(new URL("../src/auth.js", import.meta.url), "utf8");
const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const design = await readFile(new URL("../design-system.css", import.meta.url), "utf8");
const adminCss = await readFile(new URL("../src/admin.css", import.meta.url), "utf8");
const paymentFix = await readFile(new URL("../supabase/migrations/20261203000000_fix_admin_payment_transaction_limit.sql", import.meta.url), "utf8");
const riderSchema = await readFile(new URL("../supabase/migrations/20261129070000_partner_workspaces.sql", import.meta.url), "utf8");
const locationSchema = await readFile(new URL("../supabase/migrations/20261203152500_campus_location_directory.sql", import.meta.url), "utf8");

test("admin portal has a declared navigation registry", () => {
  assert.match(admin, /const P\s*=\s*\{/);
  for (const page of ["overview", "orders", "chats", "live", "riders", "finance", "influencers", "analytics", "support", "staff", "fraud", "applications", "merchants", "customers", "products", "locations", "campuses", "universities", "referrals", "audit", "settings"]) {
    assert.match(admin, new RegExp(page + ":\\["));
  }
});

test("location administration is permission-gated and exposes only verified public rows", () => {
  assert.match(admin, /locations:\["Locations","locations"\]/);
  assert.match(admin, /renderAdminLocations\(\{supabase,root,mapService:adminPlaceMapService/);
  assert.match(admin, /"products","locations","campuses"/);
  assert.match(locationSchema, /alter table public\.campus_locations enable row level security/i);
  assert.match(locationSchema, /verification_status = 'verified' and is_active/i);
  assert.match(locationSchema, /private\.has_admin_permission\('locations'\)/);
  assert.match(locationSchema, /create unique index campus_locations_osm_identity_idx/i);
  assert.match(locationSchema, /create unique index campus_locations_google_place_id_idx/i);
});

test("admin restoration includes dedicated responsive styling and operational filters", () => {
  assert.match(adminCss, /body\[data-admin-portal="true"\]/);
  assert.match(adminCss, /@media\(max-width:760px\)/);
  assert.match(admin, /admin-table-date/);
  assert.match(admin, /admin-volume-chart/);
  assert.match(admin, /riderProfiles/);
  assert.match(admin, /customer.*Orders|Orders.*customer/i);
});

test("admin page switches play a monochrome light sweep and respect reduced motion", () => {
  assert.match(admin, /function playAdminPageTransition\(\)/);
  assert.match(admin, /admin-page-switching/);
  assert.match(admin, /root\.setAttribute\("aria-busy","true"\)/);
  assert.match(admin, /root\.classList\.add\("admin-page-enter"\)/);
  assert.match(adminCss, /admin-monochrome-light-sweep/);
  assert.match(adminCss, /rgba\(247,247,242,\.98\)/);
  assert.match(adminCss, /prefers-reduced-motion:\s*reduce/);
});

test("protected admin routes show a monochrome loading indicator before session checks", () => {
  assert.match(admin, /function showAdminBootScreen\(\)/);
  assert.match(admin, /showAdminBootScreen\(\);void dashboard\(\)/);
  assert.match(admin, /Checking admin access/);
  assert.match(adminCss, /admin-boot-light-run/);
});

test("admin payment and rider modules only use schema-supported fields", () => {
  assert.match(paymentFix, /limit least\(greatest\(coalesce\(p_limit, 200\), 1\), 500\)/i);
  assert.doesNotMatch(paymentFix, /pg_catalog\.(?:least|greatest)\s*\(/i);
  assert.match(paymentFix, /private\.has_admin_permission\('finance'\)/);
  assert.match(paymentFix, /grant execute on function public\.admin_list_payment_transactions\(integer\) to authenticated/i);
  assert.match(riderSchema, /vehicle_type text/);
  assert.doesNotMatch(riderSchema, /vehicle_plate/);
  assert.match(admin, /rider_profiles","user_id,campus_id,vehicle_type,status,is_available,updated_at"/);
  assert.doesNotMatch(admin, /rider_profiles","[^"]*vehicle_plate/);
});

test("staff actions use the validated signed-in admin session", () => {
  assert.match(admin, /function renderAdminNavigation/);
  assert.match(admin, /data-revoke/);
  assert.match(admin, /button\.dataset\.revoke===user\.id/);
  assert.doesNotMatch(admin, /button\.dataset\.revoke===u\.id/);
  assert.match(admin, /staff:async/);
  assert.match(admin, /fraud:async/);
  assert.match(admin, /applications:async/);
  assert.match(admin, /support:async/);
});

test("admin record dates are formatted safely for tables and filters", () => {
  assert.match(admin, /const date=value=>\{const timestamp=Date\.parse\(value\)/);
  assert.match(admin, /Number\.isFinite\(timestamp\).*"—"/);
  assert.match(admin, /new Intl\.DateTimeFormat\("en-NG"/);
});

test("admin overview uses live operational data and handles empty database states", () => {
  assert.match(admin, /async function renderAdminOverview\(root\)/);
  assert.match(admin, /rows\("orders","id,status,payment_status,total_kobo,created_at",null,"created_at",1000\)/);
  assert.match(admin, /role_applications"\)\.select\("id",\{count:"exact",head:true\}\)\.eq\("status","pending"\)/);
  assert.match(admin, /No orders in the latest database snapshot/);
  assert.match(admin, /No paid revenue in this date range/);
  assert.match(admin, /admin-overview-range/);
  assert.match(admin, /const canOrders=owner\|\|perms\.has\(P\.orders\[1\]\)/);
  assert.match(admin, /const canApplications=owner\|\|perms\.has\(P\.applications\[1\]\)/);
  assert.match(admin, /overview:async\(\)=>renderAdminOverview\(root\)/);
});

test("admin desktop navigation is grouped, collapsible and responsive", () => {
  assert.match(admin, /adminNavGroups/);
  assert.match(admin, /renderAdminNavigation\("side-nav",selected\)/);
  assert.match(admin, /id="adminSidebarToggle"/);
  assert.match(adminCss, /data-admin-sidebar-collapsed="true"/);
  assert.match(adminCss, /grid-template-columns:repeat\(auto-fit,minmax\(min\(100%,250px\),1fr\)\)/);
  assert.match(adminCss, /@media\(max-width:900px\)/);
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
