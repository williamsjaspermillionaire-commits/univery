const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migration = fs.readFileSync(
  path.join(__dirname, "../supabase/migrations/20261210183000_fix_ambassador_code_random_bytes_schema.sql"),
  "utf8"
);

test("ambassador code generation resolves pgcrypto under an empty search_path", () => {
  assert.match(migration, /set search_path = ''/);
  assert.match(migration, /extensions\.gen_random_bytes\(4\)/);
  assert.doesNotMatch(migration, /(?<![.])gen_random_bytes\(4\)/);
});

test("ambassador code creation still requires an active approved influencer", () => {
  assert.match(migration, /private\.is_current_user_active\(\)/);
  assert.match(migration, /private\.has_approved_role\('influencer'::public\.univery_role\)/);
  assert.match(migration, /grant execute on function public\.get_or_create_ambassador_code\(\) to authenticated/);
});
