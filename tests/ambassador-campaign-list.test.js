const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migration = fs.readFileSync(
  path.join(__dirname, "../supabase/migrations/20261210190000_fix_ambassador_campaign_list_ambiguity.sql"),
  "utf8"
);

test("ambassador campaign role check qualifies all role table columns", () => {
  assert.match(migration, /from public\.user_roles ur\s+where ur\.user_id=v_uid\s+and ur\.role='influencer'\s+and ur\.status='approved'/);
  assert.match(migration, /select p\.campus_id into v_campus/);
});

test("ambassador listing only returns active campaigns within the ambassador campus", () => {
  assert.match(migration, /c\.status='active'/);
  assert.match(migration, /c\.starts_at<=pg_catalog\.now\(\)/);
  assert.match(migration, /c\.ends_at>pg_catalog\.now\(\)/);
  assert.match(migration, /c\.campus_id is null or c\.campus_id=v_campus/);
  assert.match(migration, /grant execute on function public\.ambassador_list_my_campaigns\(\) to authenticated/);
});
