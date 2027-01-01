import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const manifest = JSON.parse(await readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
const worker = await readFile(new URL("../public/service-worker.js", import.meta.url), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const firebase = await readFile(new URL("../src/firebase.js", import.meta.url), "utf8");
const main = await readFile(new URL("../src/main.js", import.meta.url), "utf8");

test("PWA manifest provides scalable install metadata and icons", () => {
  assert.equal(manifest.name.startsWith("UNIVERY"), true);
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.scope, "/");
  assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192" && icon.type === "image/png"));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.type === "image/png"));
  assert.ok(manifest.icons.every((icon) => icon.purpose === "any"));
  assert.ok(manifest.icons.every((icon) => !["/univery-pwa.svg", "/univery-mark.png"].includes(icon.src)));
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
  assert.match(worker, /catch \(error\)/);
  assert.match(worker, /Promise\.allSettled/);
  assert.match(worker, /univery-shell-v5/);
  assert.match(html, /src="\/theme\.js"/);
  assert.match(worker, /shellEntryAssets\(html\)/);
});

test("PWA install flow provides native prompt and manual browser instructions", async () => {
  const install = await readFile(new URL("../src/pwa.js", import.meta.url), "utf8");
  assert.match(install, /beforeinstallprompt/);
  assert.match(install, /promptEvent\.prompt\(\)/);
  assert.match(install, /promptEvent\.userChoice/);
  assert.match(install, /Add to Home Screen/);
  assert.match(install, /open this page in Safari/);
  assert.match(install, /Google Chrome/);
  assert.match(install, /showInstallUi\(\)/);
  assert.match(install, /appinstalled/);
  assert.doesNotMatch(install, /intent:\/\//);
});

test("Firebase messaging reuses the PWA worker registration", () => {
  assert.match(firebase, /register\("\/service-worker\.js"/);
  assert.match(firebase, /getRegistration\("\/service-worker\.js"/);
});

test("main entry imports PWA install and offline support", () => {
  assert.match(main, /import "\.\/pwa\.js"/);
});


test("logo favicon, Apple icon and install icons have their declared raster dimensions", async () => {
  for (const [file,size] of [["univery-favicon.png",32],["univery-apple-touch.png",180],["univery-app-192.png",192],["univery-app-512.png",512]]) {
    const png=await readFile(new URL("../public/"+file,import.meta.url));
    assert.equal(png.subarray(1,4).toString(),"PNG");assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
  }
  assert.match(html,/rel="icon"[^>]+href="\/univery-favicon.png"/);
  assert.match(html,/rel="apple-touch-icon"[^>]+href="\/univery-apple-touch.png"/);
});
