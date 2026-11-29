import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const admin = await readFile(new URL("../src/admin-access.js", import.meta.url), "utf8");
const chatMigration = await readFile(new URL("../supabase/migrations/20261129153341_univery_role_aware_customer_support_and_order_chat.sql", import.meta.url), "utf8");

test("customers automatically receive a persistent UNIVERY support conversation", () => {
  assert.match(app, /rpc\("start_customer_support_chat"\)/);
  assert.match(chatMigration, /create or replace function public\.start_customer_support_chat\(\)/);
  assert.match(chatMigration, /chat_customer_support_unique/);
  assert.match(chatMigration, /participant_role\)\s*select v_conversation,ur\.user_id,'admin'/);
});

test("store profile chat creates a merchant conversation, not an order conversation", () => {
  assert.match(app, /conversation_type: "merchant"/);
  assert.match(chatMigration, /conversation_type='merchant'/);
});

test("assigned riders join the same order conversation as customers and merchants", () => {
  assert.match(chatMigration, /values\(v_conversation_id,new\.customer_id,'customer'\)/);
  assert.match(chatMigration, /values\(v_conversation_id,v_merchant_owner,'merchant'\)/);
  assert.match(chatMigration, /values\(v_conversation_id,new\.assigned_rider_id,'rider'\)/);
  assert.match(chatMigration, /new\.assigned_rider_id is distinct from old\.assigned_rider_id/);
});

test("private admin portal exposes a support-permission customer chat inbox", () => {
  assert.match(admin, /chats:\s*async\s*\(\)=>/);
  assert.match(admin, /admin_join_support_chats/);
  assert.match(admin, /chat_messages/);
  assert.match(admin, /chats:\["Customer chats","support"\]/);
});
