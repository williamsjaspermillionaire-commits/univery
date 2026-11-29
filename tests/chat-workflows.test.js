import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const admin = await readFile(new URL("../src/admin-access.js", import.meta.url), "utf8");
const chatMigration = await readFile(new URL("../supabase/migrations/20261129153341_univery_role_aware_customer_support_and_order_chat.sql", import.meta.url), "utf8");
const styles = await readFile(new URL("../styles.css", import.meta.url), "utf8");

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

test("customer, merchant and rider chat has dedicated phone, tablet and landscape layouts", () => {
  assert.match(styles, /max-width:760px/);
  assert.match(styles, /min-width:761px\) and \(max-width:1100px/);
  assert.match(styles, /orientation:landscape/);
  assert.match(styles, /env\(safe-area-inset-bottom/);
  assert.match(styles, /font-size:16px/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});
test("private admin chat inbox has matching tablet and mobile layouts", () => {
  assert.match(admin, /adminChatResponsive/);
  assert.match(admin, /max-width:1100px/);
  assert.match(admin, /max-width:760px/);
  assert.match(admin, /safe-area-inset-bottom/);
  assert.match(admin, /orientation:landscape/);
});

test("admin support inbox starts on the conversation list on mobile", () => {
  assert.match(admin, /let adminChatMobileThread=false/);
  assert.match(admin, /adminChatMobileThread\?"has-thread":""/);
  assert.match(admin, /adminChatMobileThread=false;void load\("chats"\)/);
  assert.match(admin, /adminChatMobileThread=true;void load\("chats"\)/);
});
