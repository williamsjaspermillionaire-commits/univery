import test from "node:test";
import assert from "node:assert/strict";
import { createChunkedSecureStorage } from "../src/lib/chunked-secure-storage.mjs";

function memoryStore() {
  const values = new Map();
  return {
    values,
    getItemAsync: async (key) => values.get(key) ?? null,
    setItemAsync: async (key, value) => { values.set(key, value); },
    deleteItemAsync: async (key) => { values.delete(key); },
  };
}

test("secure storage round-trips long Unicode sessions in bounded UTF-8 chunks", async () => {
  const store = memoryStore();
  const storage = createChunkedSecureStorage(store, 32);
  const key = "session";
  const value = `${"token-".repeat(90)}🙂`;

  await storage.setItem(key, value);

  assert.equal(await storage.getItem(key), value);
  const indexValue = store.values.get(`${key}:index`);
  assert.match(indexValue, /^univery-secure-v1:/);
  const [, id, count] = indexValue.split(":");
  assert.ok(Number(count) > 1);
  for (let part = 0; part < Number(count); part += 1) {
    const chunk = store.values.get(`${key}:${id}:${part}`);
    assert.ok(Buffer.byteLength(chunk, "utf8") <= 32);
    assert.equal(/[\uD800-\uDBFF]$/.test(chunk), false);
  }
});

test("secure storage replaces and removes all chunks for an existing session", async () => {
  const store = memoryStore();
  const storage = createChunkedSecureStorage(store, 32);

  await storage.setItem("session", "a".repeat(100));
  const oldIndex = store.values.get("session:index");
  const oldId = oldIndex.split(":")[1];
  await storage.setItem("session", "new-session");

  assert.equal(await storage.getItem("session"), "new-session");
  assert.equal(store.values.has(`session:${oldId}:0`), false);
  await storage.removeItem("session");
  assert.equal(await storage.getItem("session"), null);
  assert.equal([...store.values.keys()].some((key) => key.startsWith("session:")), false);
});

test("secure storage reports an incomplete session instead of returning partial data", async () => {
  const store = memoryStore();
  const storage = createChunkedSecureStorage(store, 32);
  await storage.setItem("session", "a".repeat(100));
  const [, id] = store.values.get("session:index").split(":");
  await store.deleteItemAsync(`session:${id}:1`);

  await assert.rejects(storage.getItem("session"), /incomplete/);
});

test("secure storage validates adapter and chunk-size configuration", () => {
  assert.throws(() => createChunkedSecureStorage({}), /must provide/);
  assert.throws(() => createChunkedSecureStorage(memoryStore(), 16), /between 32 and 1800/);
});
