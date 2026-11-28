const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migrationDir = path.join(__dirname, "..", "supabase", "migrations");
const phaseA = fs.readFileSync(
  path.join(migrationDir, "20261128120000_phase_a_identity_and_campus.sql"),
  "utf8"
);
const onboarding = fs.readFileSync(
  path.join(migrationDir, "20261128131215_auth_onboarding_progress_and_oauth.sql"),
  "utf8"
);
const commerce = fs.readFileSync(
  path.join(migrationDir, "20261128140247_merchant_catalog_carts_orders.sql"),
  "utf8"
);
const secureIdentity = fs.readFileSync(
  path.join(migrationDir, "20261128142037_secure_identity_access_controls.sql"),
  "utf8"
);
const merchantReviewHardening = fs.readFileSync(
  path.join(migrationDir, "20261128150000_prevent_merchant_self_review.sql"),
  "utf8"
);
const appSql = `${phaseA}\n${onboarding}`;
const appTables = [
  "universities",
  "campuses",
  "profiles",
  "user_roles",
  "role_applications",
  "audit_logs"
];

function withoutLineComments(sql) {
  return sql.replace(/^\s*--.*$/gm, "");
}

function normalize(sql) {
  return withoutLineComments(sql).replace(/\s+/g, " ").trim();
}

function functionDefinition(sql, qualifiedName) {
  const escapedName = qualifiedName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const start = sql.search(new RegExp(`create or replace function\\s+${escapedName}\\s*\\(`, "i"));
  assert.notEqual(start, -1, `expected function definition for ${qualifiedName}`);
  const end = sql.indexOf("$$;", start);
  assert.notEqual(end, -1, `expected function body terminator for ${qualifiedName}`);
  return withoutLineComments(sql.slice(start, end + 3));
}

// These are static migration regressions. They do not execute RLS as separate
// anon/authenticated users; live cross-account isolation still needs staging accounts.
test("static schema review: every Phase A public table enables RLS and has a policy", () => {
  const merged = normalize(appSql);
  for (const table of appTables) {
    assert.match(
      merged,
      new RegExp(`alter table public\\.${table} enable row level security\\s*;`, "i"),
      `${table} must have RLS enabled`
    );
    assert.match(
      merged,
      new RegExp(`create policy [a-z0-9_]+ on public\\.${table}\\b`, "i"),
      `${table} must have at least one explicit policy`
    );
  }
});

test("static schema review: anon receives only read access to public catalog tables", () => {
  const clean = withoutLineComments(`${appSql}\n${commerce}`);
  const grantStatements = clean.match(/\bgrant\b[^;]*;/gi) || [];

  for (const statement of grantStatements) {
    const recipients = statement.match(/\bto\s+([^;]+);?$/i)?.[1] || "";
    const roles = recipients.split(",").map((role) => role.trim().toLowerCase());
    if (!roles.includes("anon") && !roles.includes("public")) continue;

    assert.ok(!roles.includes("public"), `no grant should target PUBLIC: ${statement}`);
    assert.match(statement, /^\s*grant\s+select\b[\s\S]*?\bon\b/i, `anon grants must be SELECT only: ${statement}`);

    const objectList = statement.split(/\bon\b/i)[1]?.split(/\bto\b/i)[0] || "";
    const publicObjects = [...objectList.matchAll(/public\.([a-z_][a-z0-9_]*)/gi)]
      .map((match) => match[1].toLowerCase())
      .sort();
    assert.ok(publicObjects.every((name) => ["campuses", "merchant_businesses", "product_categories", "products", "universities"].includes(name)), `anon grants must be limited to public catalogs: ${statement}`);
  }

  const catalogPolicies = normalize(phaseA);
  assert.match(catalogPolicies, /create policy universities_active_read on public\.universities for select to anon, authenticated using \(is_active\)/i);
  assert.match(catalogPolicies, /create policy campuses_active_read on public\.campuses for select to anon, authenticated using \( is_active and exists/i);
  assert.match(catalogPolicies, /where u\.id = campuses\.university_id and u\.is_active/i);
  assert.match(catalogPolicies, /revoke all on table public\.universities, public\.campuses, public\.profiles, public\.user_roles, public\.role_applications, public\.audit_logs from public, anon, authenticated/i);

  const commercePolicies = normalize(commerce);
  assert.match(commercePolicies, /create policy merchant_businesses_public_read on public\.merchant_businesses for select to anon, authenticated using \(status = 'approved' and is_open\)/i);
  assert.match(commercePolicies, /create policy product_categories_public_read on public\.product_categories for select to anon, authenticated using \( is_active and exists[\s\S]*?b\.status = 'approved' and b\.is_open/i);
  assert.match(commercePolicies, /create policy products_public_read on public\.products for select to anon, authenticated using \( is_available and exists[\s\S]*?b\.status = 'approved' and b\.is_open/i);
});

test("static schema review: identity and role tables expose no direct privilege writes", () => {
  const statements = withoutLineComments(appSql).match(/\bgrant\b[^;]*;/gi) || [];
  const mutation = /^\s*grant\s+(insert|update|delete|truncate|references|trigger|all)\b/i;

  for (const statement of statements) {
    if (!mutation.test(statement)) continue;
    const objectList = statement.split(/\bon\b/i)[1]?.split(/\bto\b/i)[0] || "";
    if (!/public\.user_roles\b/i.test(objectList)) continue;
    const recipients = statement.match(/\bto\s+([^;]+);?$/i)?.[1] || "";
    const roles = recipients.split(",").map((role) => role.trim().toLowerCase());
    assert.ok(!roles.some((role) => ["public", "anon", "authenticated"].includes(role)), statement);
  }

  const policies = normalize(appSql);
  assert.doesNotMatch(policies, /create policy [a-z0-9_]+ on public\.user_roles for (insert|update|delete)/i);
  assert.match(policies, /create policy role_applications_submit_self on public\.role_applications for insert to authenticated with check \( user_id = \(select auth\.uid\(\)\)/i);
});

test("static schema review: privileged RPCs are not callable by anon or PUBLIC", () => {
  const merged = normalize(appSql);
  for (const [name, signature] of [
    ["review_role_application", "uuid, public.role_application_status, text"],
    ["save_onboarding_progress", "smallint, text, uuid, jsonb, boolean"]
  ]) {
    const escapedSignature = signature.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(
      merged,
      new RegExp(`revoke all on function public\\.${name}\\(${escapedSignature}\\) from public, anon`, "i")
    );
    assert.match(
      merged,
      new RegExp(`grant execute on function public\\.${name}\\(${escapedSignature}\\) to authenticated`, "i")
    );
  }

  const review = functionDefinition(phaseA, "public.review_role_application");
  assert.match(review, /security definer/i);
  assert.match(review, /auth\.uid\(\)[\s\S]*?private\.has_approved_role\('admin'\)/i);
  assert.match(review, /administrators cannot review their own role applications/i);

  const onboardingRpc = functionDefinition(onboarding, "public.save_onboarding_progress");
  assert.match(onboardingRpc, /security definer/i);
  assert.match(onboardingRpc, /auth\.uid\(\)/i);
  assert.match(onboardingRpc, /authentication required/i);
  assert.match(onboardingRpc, /where id = v_user_id/i);
});

test("static schema review: signup triggers never grant user-supplied roles", () => {
  for (const sql of [phaseA, onboarding, secureIdentity]) {
    const trigger = functionDefinition(sql, "private.handle_new_user");
    assert.doesNotMatch(trigger, /raw_user_meta_data\s*->>\s*'roles?'/i);
    assert.match(
      normalize(trigger),
      /insert into public\.user_roles \(user_id, role, status\) values \(new\.id, 'customer', 'approved'\)/i
    );
    assert.match(
      normalize(sql),
      /revoke all on function private\.handle_new_user\(\) from public, anon, authenticated/i
    );
  }
});

test("static schema review: signup metadata cannot complete onboarding or record consent", () => {
  const trigger = normalize(functionDefinition(secureIdentity, "private.handle_new_user"));
  assert.match(trigger, /insert into public\.profiles \(id, full_name\) values \(new\.id, v_full_name\)/i);
  assert.doesNotMatch(trigger, /raw_user_meta_data\s*->>\s*'(university_id|campus_id|terms_version|privacy_version)'/i);
  assert.doesNotMatch(trigger, /onboarding_completed_at|terms_accepted_at|privacy_accepted_at/i);

  const active = normalize(functionDefinition(secureIdentity, "private.is_current_user_active"));
  assert.match(active, /p\.suspended_at is null/);
  assert.match(active, /p\.onboarding_completed_at is not null/);
  assert.match(active, /u\.email_confirmed_at is not null/);
  const onboardingRpc = normalize(functionDefinition(secureIdentity, "public.save_onboarding_progress"));
  assert.match(onboardingRpc, /private\.is_current_user_not_suspended\(\)/i);
  assert.match(onboardingRpc, /p_step = 3 and p_accept_policies is not true/i);
});

test("static schema review: administrators cannot review their own merchant businesses", () => {
  const review = normalize(functionDefinition(merchantReviewHardening, "public.review_merchant_business"));
  assert.match(review, /security definer/i);
  assert.match(review, /set search_path = ''/i);
  assert.match(review, /private\.has_approved_role\('admin'::public\.univery_role\)/i);
  assert.match(review, /select b\.status, b\.owner_id into v_status, v_owner_id/i);
  assert.match(review, /v_owner_id = \(select auth\.uid\(\)\)/i);
  assert.match(review, /administrators cannot review their own businesses/i);
  const migration = normalize(merchantReviewHardening);
  assert.match(migration, /revoke all on function public\.review_merchant_business\(uuid, text, text\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.review_merchant_business\(uuid, text, text\) to authenticated/i);
});
