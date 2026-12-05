import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import domain from "../domain.js";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const admin = await readFile(new URL("../src/admin-access.js", import.meta.url), "utf8");
const chatMigration = await readFile(new URL("../supabase/migrations/20261129153341_univery_role_aware_customer_support_and_order_chat.sql", import.meta.url), "utf8");
const merchantChatMigration = await readFile(new URL("../supabase/migrations/20261203110000_secure_merchant_chat_start.sql", import.meta.url), "utf8");
const universityWideChatMigration = await readFile(new URL("../supabase/migrations/20261205185139_allow_university_wide_store_chat.sql", import.meta.url), "utf8");
const styles = await readFile(new URL("../styles.css", import.meta.url), "utf8");

test("customers automatically receive a persistent UNIVERY support conversation", () => {
  assert.match(app, /rpc\("start_customer_support_chat"\)/);
  assert.match(chatMigration, /create or replace function public\.start_customer_support_chat\(\)/);
  assert.match(chatMigration, /chat_customer_support_unique/);
  assert.match(chatMigration, /participant_role\)\s*select v_conversation,ur\.user_id,'admin'/);
});

test("store profile chat creates a merchant conversation, not an order conversation", () => {
  assert.match(app, /rpc\("start_merchant_chat",\s*\{\s*p_business_id:\s*businessId\s*\}\)/);
  assert.match(chatMigration, /conversation_type='merchant'/);
});

test("merchant chat creation uses a scoped RPC instead of direct browser inserts", () => {
  assert.match(merchantChatMigration, /security definer[\s\S]*set search_path = ''/i);
  assert.match(merchantChatMigration, /private\.has_approved_role\('customer'::public\.univery_role\)/);
  assert.match(merchantChatMigration, /b\.campus_id = v_campus_id[\s\S]*b\.status = 'approved'/);
  assert.match(merchantChatMigration, /revoke insert on table public\.chat_conversations from authenticated/i);
  assert.match(merchantChatMigration, /grant execute on function public\.start_merchant_chat\(uuid\) to authenticated/i);
  assert.match(merchantChatMigration, /notify pgrst,\s*'reload schema'/i);
  assert.doesNotMatch(app, /\.from\("chat_conversations"\)\.insert/);
});

test("customers can start a private store chat across campuses within their university", () => {
  assert.match(universityWideChatMigration, /select p\.campus_id, p\.university_id/);
  assert.match(universityWideChatMigration, /b\.university_id = v_university_id/);
  assert.doesNotMatch(universityWideChatMigration, /b\.campus_id = v_campus_id/);
  assert.match(universityWideChatMigration, /campus_id, conversation_type[\s\S]*v_campus_id, 'merchant'/);
  assert.match(universityWideChatMigration, /private\.is_current_user_active\(\)/);
  assert.match(universityWideChatMigration, /private\.has_approved_role\('customer'::public\.univery_role\)/);
});

test("store messaging opens even when the separate support-chat bootstrap fails", async () => {
  const values = new Map();
  const host = { innerHTML: "" };
  const conversation = {
    id: "conversation-1",
    order_id: null,
    business_id: "store-1",
    conversation_type: "merchant",
    updated_at: "2026-12-03T10:00:00.000Z"
  };
  const participants = [
    { conversation_id: conversation.id, user_id: "customer-1", participant_role: "customer", last_read_at: null },
    { conversation_id: conversation.id, user_id: "merchant-1", participant_role: "merchant", last_read_at: null }
  ];
  let merchantChatCall;

  function query(table) {
    let operation = "select";
    let filters = {};
    const result = () => {
      if (table === "chat_conversations" && filters.created_by) return { data: null, error: null };
      if (table === "chat_conversations") return { data: [conversation], error: null };
      if (table === "chat_participants" && operation === "select") return { data: participants, error: null };
      if (operation === "update") return { data: null, error: null };
      return { data: [], error: null };
    };
    const builder = {
      select() { return this; },
      insert(value) { operation = "insert"; insertedConversation = value; return this; },
      update() { operation = "update"; return this; },
      eq(key, value) { filters[key] = value; return this; },
      is(key, value) { filters[key] = value; return this; },
      in() { return this; },
      order() { return this; },
      limit() { return this; },
      maybeSingle() { return Promise.resolve(result()); },
      single() { return Promise.resolve(result()); },
      then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject); }
    };
    return builder;
  }

  const client = {
    from: query,
    async rpc(name, args) {
      if (name === "start_merchant_chat") {
        merchantChatCall = { name, args };
        return { data: conversation.id, error: null };
      }
      if (name === "start_customer_support_chat") {
        return { data: null, error: { message: "Support chat is not configured" } };
      }
      return { data: null, error: null };
    },
    channel() {
      return { on() { return this; }, subscribe() { return this; } };
    },
    removeChannel() {}
  };
  const document = {
    activeElement: null,
    documentElement: { dataset: {}, style: {} },
    body: { classList: { toggle() {} } },
    getElementById(id) { return id === "app" ? host : null; },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
  const window = {
    UNIVERY_CONTEXT: {
      preview: false,
      roles: ["customer"],
      user: { id: "customer-1" },
      profile: { campus_id: "campus-1", university_id: "university-1" },
      campusLabel: "University of Port Harcourt · Choba"
    },
    UNIVERY_SUPABASE: client,
    UNIVERY_CATALOG: {
      async listUniversityCatalog() {
        return {
          businesses: [{
            id: "store-1",
            name: "Choba Store",
            campusId: "campus-1",
            universityId: "university-1",
            deliveryFee: "₦300",
            isOpen: true
          }],
          categories: [],
          products: []
        };
      }
    },
    UniveryDomain: domain,
    UNIVERY_IS_SAFE_CLOUDINARY_IMAGE_URL: () => false,
    addEventListener() {},
    clearTimeout() {},
    setTimeout() { return 1; },
    scrollTo() {}
  };
  window.location = { search: "", origin: "http://localhost", pathname: "/", assign() {} };
  window.document = document;
  const location = window.location;
  const localStorage = {
    getItem(key) { return values.get(key) || null; },
    setItem(key, value) { values.set(key, String(value)); }
  };

  vm.runInNewContext(app, {
    window, document, localStorage, location, URLSearchParams, crypto: webcrypto, console
  }, { filename: "app.js" });
  await new Promise((resolve) => setImmediate(resolve));
  window.App.openMerchant("store-1");

  assert.match(host.innerHTML, /Message this store/);
  await window.App.startMerchantChat("store-1");

  assert.equal(merchantChatCall.name, "start_merchant_chat");
  assert.equal(merchantChatCall.args.p_business_id, "store-1");
  assert.match(host.innerHTML, /class="chat-thread"/);
  assert.match(host.innerHTML, /Choba Store/);
  assert.match(host.innerHTML, /UNIVERY Support is temporarily unavailable/);
  assert.match(host.innerHTML, /id="chat-message-input"/);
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
