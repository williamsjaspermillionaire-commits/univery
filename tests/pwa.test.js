import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const manifest = JSON.parse(await readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
const worker = await readFile(new URL("../public/service-worker.js", import.meta.url), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const firebase = await readFile(new URL("../src/firebase.js", import.meta.url), "utf8");
const main = await readFile(new URL("../src/main.js", import.meta.url), "utf8");

test("PWA manifest provides install metadata and icon sizes", () => {
  assert.equal(manifest.name.startsWith("UNIVERY"), true);
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.scope, "/");
  assert.ok(manifest.icons.some((icon) => icon.sizes === "320x320"));
  assert.ok(manifest.icons.every((icon) => icon.src && icon.type === "image/png"));
});

test("document declares Android/Desktop and Apple home-screen metadata", () => {
  assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(html, /apple-mobile-web-app-capable/);
  assert.match(html, /apple-touch-icon/);
});

test("PWA worker caches the app shell but bypasses API requests", () => {
  assert.match(worker, /request\.mode === "navigate"/);
  assert.match(worker, /rest\|auth\|functions\|storage\|realtime\|api/);
  assert.match(worker, /onBackgroundMessage/);
  assert.ok(worker.includes("Promise.allSettled"));
  assert.ok(!worker.includes('"/styles.css"'));
  assert.ok(!worker.includes('"/design-system.css"'));
  assert.ok(!worker.includes('"/favicon.svg"'));
  assert.ok(!worker.includes('"/univery-logo.png"'));
});

test("Firebase messaging reuses the PWA worker registration", () => {
  assert.match(firebase, /register\("\/service-worker\.js"/);
  assert.match(firebase, /getRegistration\("\/service-worker\.js"/);
});

test("install UI only appears with the native browser install prompt", async () => {
  const install = await readFile(new URL("../src/pwa.js", import.meta.url), "utf8");
  assert.match(install, /beforeinstallprompt/);
  assert.match(install, /promptEvent\.prompt\(\)/);
  assert.match(install, /promptEvent\.userChoice/);
  assert.match(install, /Add to Home Screen/);
  assert.match(install, /open this page in Safari, tap Share/);
  assert.match(install, /intent:\/\/univery\.vercel\.app/);
  assert.match(install, /appinstalled/);
});

test("main entry imports PWA install and offline support", () => {
  assert.match(main, /import "\.\/pwa\.js"/);
});
