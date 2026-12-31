import test from "node:test";
import assert from "node:assert/strict";
import { createAuthStorage, rememberSession } from "../src/lib/auth-storage.mjs";

function mockStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    has(key) { return values.has(key); }
  };
}

test("remembered sessions use local storage", () => {
  const local = mockStorage();
  const session = mockStorage();
  const storage = createAuthStorage({ localStorage: local, sessionStorage: session });
  rememberSession(storage, true);
  storage.setItem("univery-auth-v1", "session");
  assert.equal(local.getItem("univery-auth-v1"), "session");
  assert.equal(session.getItem("univery-auth-v1"), null);
  assert.equal(storage.getItem("univery-auth-v1"), "session");
});

test("session-only sign-in uses session storage while PKCE verifier persists across tabs", () => {
  const local = mockStorage();
  const session = mockStorage();
  const storage = createAuthStorage({ localStorage: local, sessionStorage: session });
  rememberSession(storage, false);
  storage.setItem("univery-auth-v1", "session");
  storage.setItem("univery-auth-v1-code-verifier", "pkce");
  assert.equal(session.getItem("univery-auth-v1"), "session");
  assert.equal(local.getItem("univery-auth-v1"), null);
  assert.equal(local.getItem("univery-auth-v1-code-verifier"), "pkce");
  assert.equal(storage.getItem("univery-auth-v1-code-verifier"), "pkce");
});

test("removing an auth item clears both browser stores", () => {
  const local = mockStorage();
  const session = mockStorage();
  const storage = createAuthStorage({ localStorage: local, sessionStorage: session });
  rememberSession(storage, true);
  storage.setItem("univery-auth-v1", "remembered");
  rememberSession(storage, false);
  storage.removeItem("univery-auth-v1");
  assert.equal(local.getItem("univery-auth-v1"), null);
  assert.equal(session.getItem("univery-auth-v1"), null);
});

test("new devices default to session-only authentication and still retain PKCE verifier", () => {
  const local = mockStorage(), session = mockStorage();
  const storage = createAuthStorage({ localStorage: local, sessionStorage: session });
  storage.setItem("univery-auth-v1", "session");
  storage.setItem("univery-auth-v1-code-verifier", "pkce");
  assert.equal(local.getItem("univery-auth-v1"), null);
  assert.equal(session.getItem("univery-auth-v1"), "session");
  assert.equal(local.getItem("univery-auth-v1-code-verifier"), "pkce");
});
