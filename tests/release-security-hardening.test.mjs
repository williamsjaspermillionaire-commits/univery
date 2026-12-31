import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Vercel adds conservative browser response security headers without constraining resource integrations", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const global = Object.fromEntries(config.headers.find(rule => rule.source === "/(.*)").headers.map(({key,value}) => [key.toLowerCase(), value]));
  assert.equal(global["x-content-type-options"], "nosniff");
  assert.equal(global["x-frame-options"], "DENY");
  assert.equal(global["referrer-policy"], "strict-origin-when-cross-origin");
  assert.match(global["permissions-policy"], /geolocation=\(self\)/);
  assert.match(global["permissions-policy"], /camera=\(self\)/);
  assert.match(global["permissions-policy"], /microphone=\(self\)/);
  assert.match(global["permissions-policy"], /usb=\(\)/);
  // The staged CSP needs full third-party integration testing before enforcement.
  assert.equal(global["content-security-policy"], undefined);
  assert.equal(config.crons.length, 2);
  assert.ok(config.rewrites.some(rule => rule.destination === "/index.html"));
});
