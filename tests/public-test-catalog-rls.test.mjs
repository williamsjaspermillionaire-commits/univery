import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const migration = fs.readFileSync(
  new URL("../supabase/migrations/20261212091500_separate_test_catalog_from_public_reads.sql", import.meta.url),
  "utf8"
);

test("explicit QA seed markers are moved into server-managed test flags", () => {
  assert.match(migration, /merchant_businesses[\s\S]*?add column if not exists is_test boolean not null default false/i);
  assert.match(migration, /products[\s\S]*?add column if not exists is_test boolean not null default false/i);
  assert.match(migration, /name ~\* '\^TEST\[\[:space:\]\]\*\[·:—-\]'/i);
  assert.match(migration, /TEMPORARY TEST SHOP — NOT A REAL MERCHANT/i);
  assert.match(migration, /Temporary UNIVERY test-catalog item for browsing, cart, checkout and order-flow QA/i);
});

test("authenticated clients cannot set or change the test catalog classification", () => {
  assert.match(migration, /create or replace function private\.guard_test_catalog_flags\(\)/i);
  assert.match(migration, /security definer[\s\S]*?set search_path = ''/i);
  assert.match(migration, /if auth\.uid\(\) is not null then[\s\S]*?new\.is_test := false/i);
  assert.match(migration, /new\.is_test is distinct from old\.is_test[\s\S]*?using errcode = '42501'/i);
  assert.match(migration, /merchant_businesses_guard_test_flag/i);
  assert.match(migration, /products_guard_test_flag/i);
  assert.match(migration, /revoke all on function private\.guard_test_catalog_flags\(\) from public, anon, authenticated/i);
});

test("public store and product reads exclude test businesses and products", () => {
  assert.match(migration, /create policy merchant_businesses_public_read[\s\S]*?and not is_test/i);
  assert.match(migration, /create policy product_categories_public_read[\s\S]*?and not b\.is_test/i);
  assert.match(migration, /create policy products_public_read[\s\S]*?and not is_test[\s\S]*?and not b\.is_test/i);
  assert.match(migration, /cat\.is_active/i);
});

test("merchant-owner and product-admin read policies are left intact", () => {
  assert.doesNotMatch(migration, /drop policy if exists merchant_businesses_(?:owner|admin)_read/i);
  assert.doesNotMatch(migration, /drop policy if exists products_(?:owner|admin)_read/i);
  assert.doesNotMatch(migration, /drop policy if exists product_categories_(?:owner|admin)_read/i);
});
