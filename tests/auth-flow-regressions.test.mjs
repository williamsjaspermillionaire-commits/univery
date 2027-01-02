import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { measurePasswordStrength } from "../src/password-strength.mjs";
import { normalizeNigerianPhone, safeRedirectTarget } from "../src/services/identity.js";

const source = fs.readFileSync(new URL("../src/auth.js", import.meta.url), "utf8")
  .replace(/^import .*;$/gm, "")
  .replace("export async function startAuthentication", "async function startAuthentication")
  .replace(/^export \{.*\};$/gm, "")
  + "\nthis.testStartAuthentication = startAuthentication;";

function storage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key)
  };
}

async function harness({ href = "https://univery.example/", recovery = false, signedIn = false, pending = null, accountId = "user-1", signupResult = null, appleEnabled = false } = {}) {
  let authCallback, authForm, interval, currentHtml = "", identitySet = 0;
  const updates = [], callbacks = [], uploads = [], navigation = [], toasts = [], oauthCalls = [];
  const clickHandlers = new Map();
  const local = storage(pending ? { "univery.pending-avatar.v1": pending } : {});
  const session = storage();
  let url = new URL(href);
  const location = { get href() { return url.href; }, get origin() { return url.origin; }, get pathname() { return url.pathname; }, get search() { return url.search; }, get hash() { return url.hash; }, replace(target) { navigation.push(target); }, reload() { navigation.push("reload"); } };
  const elements = new Map();
  const host = {
    set innerHTML(value) { currentHtml = value; elements.clear(); },
    get innerHTML() { return currentHtml; },
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, {
        addEventListener(name, fn) { if (selector === "#auth-form" && name === "submit") authForm = fn; if (name === "click") clickHandlers.set(selector,fn); },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        focus() {}, setAttribute() {}, disabled: false
      });
      return elements.get(selector);
    },
    querySelectorAll() { return []; }
  };
  const user = { id: accountId, email: "demo@example.com", email_confirmed_at: "2026-12-01", identities: [{ provider: "email" }] };
  const window = {
    localStorage: local, sessionStorage: session, location,
    history: { replaceState(_state, _unused, value) { url = new URL(value, url); } },
    setInterval(callback) { interval = callback; return 1; }, clearInterval() {},
    setTimeout(callback) { callback(); },
    App: { setIdentity() { identitySet++; }, setPage(page) { navigation.push(page); }, showToast(message) { toasts.push(message); } }
  };
  const now = Date.now(), fakeDate = class extends Date { static now() { return this.time ?? now; } };
  const mock = {
    auth: {
      onAuthStateChange(callback) { authCallback = callback; return { data: { subscription: { unsubscribe() {} } } }; },
      async getSession() {
        if (recovery) authCallback("PASSWORD_RECOVERY", { user });
        return { data: { session: signedIn || recovery ? { user } : null }, error: null };
      },
      async getUser() { return { data: { user }, error: null }; },
      async signInWithOAuth(options) { oauthCalls.push(options); return { data: {}, error: null }; },
      async signUp(input) { callbacks.push(input.options.emailRedirectTo); return signupResult || { data: { user, session: null }, error: null }; },
      async updateUser(input) { updates.push(input); return { data: { user }, error: null }; }
    },
    storage: { from() { return { async upload(path) { uploads.push(path); return {}; } }; } },
    from() { return { update() { return { eq: async () => ({}) }; } }; }
  };
  const context = vm.createContext({
    window, localStorage: local, document: { getElementById: () => host }, URL, URLSearchParams,
    Date: fakeDate, Blob, atob, console, FormData: class { constructor(form) { this.values = form.values; } entries() { return Object.entries(this.values); } },
    authStorage: {}, setRememberSession() {}, errorMessage: () => "Request failed",
    getAppleProviderAvailability: async () => appleEnabled,
    measurePasswordStrength, normalizeNigerianPhone, safeRedirectTarget,
    getCampusOptions: async () => [],
    getIdentity: async () => ({
      user, profile: { full_name: "Member", phone: "+2348012345678", university_id: "u", campus_id: "c", affiliation_type: "visitor" },
      roles: ["customer"], onboarding: { completed: true, policiesAccepted: true, preferences: [] }
    }),
    POLICY_COPY: {}, UNIPORT_FACULTIES: [], UNIPORT_FACULTY_DEPARTMENTS: {},
    renderPublicHome() { host.innerHTML = "PUBLIC_HOME"; }
  });
  vm.runInContext(source, context);
  await context.testStartAuthentication(mock);
  return {
    window, local, host, get html() { return currentHtml; }, updates, callbacks, uploads, navigation, toasts, oauthCalls,
    click: selector => clickHandlers.get(selector)?.(),
    get identitySet() { return identitySet; },
    emit: (event) => authCallback(event, { user }),
    tick(seconds) { fakeDate.time = now + seconds * 1000; interval?.(); },
    submit: async (values, checked = true) => authForm({
      preventDefault() {}, currentTarget: { values, querySelector: () => ({ checked }) }
    }),
    resendButton: () => host.querySelector('[data-action="resend"]')
  };
}

test("recovery callback leaves the password form open and accepts fresh password without email input", async () => {
  const ui = await harness({ recovery: true });
  assert.match(ui.html, /data-auth-screen="password"/);
  assert.doesNotMatch(ui.html, /name="email"/);
  await ui.submit({ password: "Tractor!Moon76River", confirm_password: "Tractor!Moon76River" });
  assert.equal(ui.updates.length, 1);
  assert.equal(ui.updates[0].password, "Tractor!Moon76River");
  assert.equal(ui.identitySet, 1);
});

test("register carries approved partner intent in callback and resend becomes enabled after cooldown", async () => {
  const ui = await harness();
  ui.window.UNIVERY_OPEN_AUTH("register", "merchant");
  assert.doesNotMatch(ui.html, /name="remember_session" checked/);
  await ui.submit({ full_name: "Demo User", email: "demo@example.com", phone: "08012345678", password: "Tractor!Moon76River", confirm_password: "Tractor!Moon76River" });
  assert.match(ui.html, /data-auth-screen="verification"/);
  assert.equal(new URL(ui.callbacks[0]).searchParams.get("partner"), "merchant");
  ui.tick(61);
  assert.equal(ui.resendButton().disabled, false);
});

test("verified partner intent survives a new browser tab and only navigates to approved request workflow", async () => {
  const ui = await harness({ href: "https://univery.example/?partner=rider", signedIn: true });
  assert.equal(ui.identitySet, 1);
  assert.ok(ui.navigation.includes("profile"));
  assert.match(ui.toasts[0], /Applications require review/);
  assert.equal(new URL(ui.window.location.href).searchParams.has("partner"), false);
  ui.emit("SIGNED_IN");
  assert.equal(ui.identitySet, 1);
});

test("another account's pending avatar is never uploaded", async () => {
  const pending = JSON.stringify({ userId: "user-other", expiresAt: Date.now() + 60000, dataUrl: "data:image/jpeg;base64,YQ==" });
  const ui = await harness({ signedIn: true, pending });
  assert.deepEqual(ui.uploads, []);
  assert.equal(ui.local.getItem("univery.pending-avatar.v1"), pending);
});

test("verified matching account uploads pending photo and clears the private local copy", async () => {
  const pending = JSON.stringify({ userId: "user-1", expiresAt: Date.now() + 60000, dataUrl: "data:image/jpeg;base64,YQ==" });
  const ui = await harness({ signedIn: true, pending });
  assert.deepEqual(ui.uploads, ["user-1/avatar.jpg"]);
  assert.equal(ui.local.getItem("univery.pending-avatar.v1"), null);
});

test("Apple social button stays disabled until provider is enabled, then uses the existing callback", async () => {
  const off = await harness({appleEnabled:false});
  off.window.UNIVERY_OPEN_AUTH("register", "merchant");
  await Promise.resolve(); await Promise.resolve();
  assert.equal(off.host.querySelector('[data-action="apple"]').disabled,true);
  await off.click('[data-action="apple"]');
  assert.equal(off.oauthCalls.length,0);
  const on = await harness({appleEnabled:true});
  on.window.UNIVERY_OPEN_AUTH("register", "merchant");
  await Promise.resolve(); await Promise.resolve();
  assert.equal(on.host.querySelector('[data-action="apple"]').disabled,false);
  await on.click('[data-action="apple"]');
  assert.equal(on.oauthCalls.length,1);
  assert.equal(on.oauthCalls[0].provider,"apple");
  assert.equal(new URL(on.oauthCalls[0].options.redirectTo).searchParams.get("partner"),"merchant");
});
