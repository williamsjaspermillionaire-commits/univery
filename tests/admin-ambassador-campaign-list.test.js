const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migration = fs.readFileSync(
  path.join(__dirname, "../supabase/migrations/20261210184500_fix_admin_ambassador_campaign_list_ambiguity.sql"),
  "utf8"
);

test("admin campaign list qualifies auth user id separately from its output id", () => {
  assert.match(migration, /from auth\.users u\s+where u\.id=v_uid/);
  assert.match(migration, /select c\.id,c\.name,c\.description/);
});

test("campaign listing still requires owner or approved admin influencer permission", () => {
  assert.match(migration, /lower\(coalesce\(u\.email,''\)\)='williamsjaspermillionaire@gmail\.com'/);
  assert.match(migration, /ur\.role='admin' and ur\.status='approved'/);
  assert.match(migration, /p\.permission in \('influencers','\*'\)/);
  assert.match(migration, /grant execute on function public\.admin_list_ambassador_campaigns\(\) to authenticated/);
});
