import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { supportsAirdropWebGL2, bindAirdropModel, getAirdropSceneState, getAirdropViewport, getAirdropPackageOffset } from "../src/airdrop-timeline.mjs";

const moduleSource = await readFile(new URL("../src/airdrop-hero.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/airdrop-hero.css", import.meta.url), "utf8");
const home = await readFile(new URL("../src/public-home.js", import.meta.url), "utf8");
const notices = await readFile(new URL("../THIRD_PARTY_NOTICES.md", import.meta.url), "utf8");

test("airdrop hero is mounted only on the public home page and preserves existing auth actions", () => {
  assert.match(moduleSource, /data-public-page="home"/);
  assert.match(moduleSource, /data-public-auth="register"/);
  assert.match(moduleSource, /href="\/explore"/);
  assert.match(home, /mountAirdropHero/);
});

test("airdrop story is scroll-driven and includes the five delivery chapters", () => {
  assert.match(moduleSource, /requestAnimationFrame/);
  assert.match(moduleSource, /getAirdropSceneState/);
  assert.match(moduleSource, /airdrop-package-y/);
  assert.match(moduleSource, /airdrop-cargo-y/);
  assert.match(moduleSource, /airdrop-goods-y/);
  assert.doesNotMatch(moduleSource, /setTimeout\(\(\) => \{\s*if \(!sticky\.classList\.contains\("airdrop-model-ready"\)\)/);
  assert.ok(!moduleSource.includes("script.integrity"), "3D viewer must not be blocked by a stale SRI hash");
  assert.match(moduleSource, /univery-airdrop-secondary-cargo/);
  assert.match(styles, /univery-airdrop-secondary-cargo/);
  assert.match(styles, /Premium landing environment/);
  assert.match(moduleSource, /Parachute deployed/);
  assert.match(moduleSource, /univery-airdrop-cargo-ramp/);
  assert.match(moduleSource, /univery-airdrop-goods/);
  assert.match(moduleSource, /univery-airdrop-terrain/);
  assert.match(moduleSource, /model-viewer/);
  assert.match(moduleSource, /AIRCRAFT_MODEL = "https:\/\/cdn\.mint\.gg\/owned-artifacts\/e2220dc267ffa54926bd4f51c2382a539127efc05d4f8642ec381309eec22d98"/);
  assert.match(moduleSource, /Four-engine cargo transport aircraft in flight/);
  assert.match(moduleSource, /airdrop-model-ready/);
  assert.doesNotMatch(moduleSource, /sketchfab\.com\/models/);
  assert.match(notices, /historical reference only/);
  assert.match(moduleSource, /PARACHUTE_MODEL/);
  assert.match(moduleSource, /data-model-src/);
  assert.match(moduleSource, /airdrop-parachute-ready/);
  assert.match(moduleSource, /Delivery, made simple/);
  assert.match(styles, /height:360vh/);
  assert.ok(styles.includes("var(--airdrop-plane-y"), "CSS must apply the scroll-driven vertical aircraft position");
});

test("airdrop hero adapts to small screens and reduced-motion preferences", () => {
  assert.match(styles, /@media\(max-width:760px\)/);
  assert.match(styles, /@media\(max-width:380px\)/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
  assert.match(moduleSource, /airdrop-reduced-motion/);
  assert.match(styles, /\.univery-airdrop-aircraft/);
  assert.match(styles, /airdrop-model-fallback/);
  assert.match(styles, /@media \(min-width:761px\) and \(max-width:1100px\)/);
  assert.match(styles, /@media \(max-width:420px\)/);
  assert.match(styles, /@media \(max-height:700px\) and \(min-width:761px\)/);
  assert.match(moduleSource, /AIRCRAFT_MODEL = "https:\/\/cdn\.mint\.gg\/owned-artifacts\/e2220dc267ffa54926bd4f51c2382a539127efc05d4f8642ec381309eec22d98"/);
  assert.doesNotMatch(moduleSource, /setTimeout\(\(\) => \{\s*if \(!sticky\.classList\.contains\("airdrop-model-ready"\)\)/);
});

test("aircraft travels vertically downward as scroll progress increases", () => {
  const start = getAirdropSceneState(0);
  const quarter = getAirdropSceneState(0.25);
  const halfway = getAirdropSceneState(0.5);
  const end = getAirdropSceneState(0.62);

  assert.equal(start.planeY, -30);
  assert.ok(quarter.planeY > start.planeY, "aircraft should move down during the first scroll segment");
  assert.ok(halfway.planeY > quarter.planeY, "aircraft should continue moving down as the page scrolls");
  assert.ok(end.planeY > halfway.planeY, "aircraft should keep descending until it exits below the scene");
  assert.ok(end.planeY - start.planeY > 100, "aircraft should travel more than one viewport height");
  assert.equal(start.planeOpacity, 1, "aircraft must be visible when the scene starts");
  assert.equal(halfway.planeOpacity, 1, "aircraft must not fade out before its vertical pass is complete");
});

test("the cargo releases after the plane starts descending and the parachute follows downward", () => {
  const beforeRelease = getAirdropSceneState(0.3);
  const releaseStart = getAirdropSceneState(0.35);
  const canopyOpen = getAirdropSceneState(0.55);
  const lateDescent = getAirdropSceneState(0.88);
  const mobile = getAirdropSceneState(0.88, true);

  assert.equal(beforeRelease.release, 0);
  assert.ok(releaseStart.release > 0);
  assert.ok(canopyOpen.canopyOpen > 0.8);
  assert.ok(lateDescent.packageY > releaseStart.packageY);
  assert.ok(mobile.packageY > releaseStart.packageY);
  assert.ok(mobile.packageY > lateDescent.packageY - 20);
  assert.ok(getAirdropSceneState(0.35).rampOpen > 0, "cargo ramp should begin opening before release");
  assert.ok(getAirdropSceneState(0.5).goodsDrop > 0.8, "goods should visibly leave the aircraft");
  assert.ok(getAirdropSceneState(0.88).terrain > 0.8, "landing terrain should be visible before touchdown");
  assert.ok(getAirdropSceneState(0.94).impact > 0.8, "package touchdown should trigger an impact");
  assert.ok(getAirdropSceneState(1).landed > 0.99, "package should finish on the terrain");
});

test("3D model licence details are not displayed on the website", () => {
  assert.ok(!moduleSource.includes("univery-airdrop-credits"));
  assert.ok(!moduleSource.includes("Mint · CC0 1.0"));
});


test("released cargo stays at the aircraft release point while its parachutes descend", () => {
  const before = getAirdropSceneState(0.30);
  const atRelease = getAirdropSceneState(0.43);
  const afterRelease = getAirdropSceneState(0.60);
  assert.ok(atRelease.cargoY > before.cargoY, "cargo should leave from the moving aircraft");
  assert.equal(afterRelease.cargoY, atRelease.cargoY, "released cargo origin should remain fixed as parcels descend");
  assert.ok(afterRelease.goodsDrop > atRelease.goodsDrop, "multiple parcels should continue descending after release");
});

test("WebGL2 preflight safely reports support and releases the detached probe", () => {
  let canvasType, contextType, cleanup = 0;
  const canvas = { getContext(type) {
    contextType = type;
    return { isContextLost: () => false, getExtension(name) {
      assert.equal(name, "WEBGL_lose_context");
      return { loseContext() { cleanup++; } };
    } };
  } };
  const doc = { createElement(type) { canvasType = type; return canvas; } };
  assert.equal(supportsAirdropWebGL2(doc), true);
  assert.equal(canvasType, "canvas");
  assert.equal(contextType, "webgl2");
  assert.equal(canvas.width, 1);
  assert.equal(canvas.height, 1);
  assert.equal(cleanup, 1);
});

test("WebGL2 preflight fails safely for absent, unsupported, throwing, or lost contexts", () => {
  const docFor = (getContext) => ({ createElement: () => ({ getContext }) });
  assert.equal(supportsAirdropWebGL2(null), false);
  assert.equal(supportsAirdropWebGL2(docFor(() => null)), false);
  assert.equal(supportsAirdropWebGL2(docFor(() => { throw new Error("disabled"); })), false);
  assert.equal(supportsAirdropWebGL2({ createElement() { throw new Error("disabled"); } }), false);
  assert.equal(supportsAirdropWebGL2(docFor(() => ({ isContextLost: () => true, getExtension: () => null }))), false);
  assert.equal(supportsAirdropWebGL2(docFor(() => ({ isContextLost: () => false, getExtension() { throw new Error("cleanup unavailable"); } }))), true);
});

test("the public home does not insert or load model-viewer without WebGL2 and keeps transparent SVG fallback", () => {
  assert.match(moduleSource, /supportsAirdropWebGL2\(root\.ownerDocument \|\| root\)/);
  assert.match(moduleSource, /markup\(modelViewerCapable\)/);
  assert.equal((moduleSource.match(/modelViewerCapable \? `<model-viewer/g) || []).length, 2);
  assert.match(moduleSource, /modelViewerCapable\s*\? loadModelViewer\(\)/);
  assert.match(moduleSource, /modelViewerCapable && state\.progress > 0\.30/);
  assert.match(moduleSource, /<svg class="univery-airdrop-vector-aircraft"/);
  assert.doesNotMatch(moduleSource, /class="univery-airdrop-fallback-aircraft"|airdrop-photo-ready|FALLBACK_AIRCRAFT_IMAGE/);
  assert.match(styles, /airdrop-model-ready:not\(\.airdrop-model-fallback\).*univery-airdrop-vector-aircraft/);
});

test("vector fallback remains until the first rendered frame and is restored on context loss", () => {
  const host = { classList: { values: new Set(), toggle(name, on) { if (on) this.values.add(name); else this.values.delete(name); }, contains(name) { return this.values.has(name); } } };
  const plane = new EventTarget();
  const controller = new AbortController();
  const status = bindAirdropModel(plane, host, { readyClass: "ready", fallbackClass: "fallback", signal: controller.signal });
  assert.equal(host.classList.contains("ready"), false, "model download alone cannot remove the poster");
  plane.dispatchEvent(new Event("before-render"));
  plane.dispatchEvent(new Event("progress"));
  assert.equal(host.classList.contains("ready"), false);
  plane.dispatchEvent(new Event("load"));
  assert.equal(host.classList.contains("ready"), true);
  plane.dispatchEvent(new CustomEvent("error", { detail: { type: "webglcontextlost" } }));
  assert.equal(host.classList.contains("ready"), false);
  assert.equal(host.classList.contains("fallback"), true);
  plane.dispatchEvent(new Event("load"));
  assert.equal(host.classList.contains("ready"), true, "a newly rendered frame can replace the poster again");
  assert.equal(host.classList.contains("fallback"), false);
  plane.dispatchEvent(new Event("webglcontextlost"));
  assert.equal(host.classList.contains("fallback"), true);
  status.fail();
  controller.abort();
  plane.dispatchEvent(new Event("load"));
  assert.equal(host.classList.contains("ready"), false, "detached hero must not be resurrected");
});

test("first-frame and failure state is independent for the aircraft and parachute", () => {
  const classes = new Set();
  const host = { classList: { toggle(name, on) { if (on) classes.add(name); else classes.delete(name); } } };
  const plane = new EventTarget(), parachute = new EventTarget();
  const controller = new AbortController();
  const a = bindAirdropModel(plane, host, { readyClass: "plane-ready", fallbackClass: "plane-fallback", signal: controller.signal });
  const b = bindAirdropModel(parachute, host, { readyClass: "chute-ready", fallbackClass: "chute-fallback", signal: controller.signal });
  a.fail();
  parachute.dispatchEvent(new Event("load"));
  assert.deepEqual([...classes].sort(), ["chute-ready", "plane-fallback"]);
  b.fail();
  assert.deepEqual([...classes].sort(), ["chute-fallback", "plane-fallback"]);
  assert.doesNotMatch(moduleSource, /fallbackAircraft.*setAttribute\("hidden"/);
  assert.match(moduleSource, /airdrop-vector-aircraft/);
  assert.match(moduleSource, /dataset\.failed/);
});

test("pinning leaves the actual public header clear and fits the short landscape viewport", () => {
  const base = { width: 390, left: 4, sectionHeight: 2100, viewportHeight: 844, headerBottom: 70 };
  const start = getAirdropViewport({ ...base, top: 80, bottom: 2180 });
  assert.deepEqual(start, { pinned: false, top: 0, left: 0, width: 390, height: 774, progress: 0 });
  const pinned = getAirdropViewport({ ...base, top: -300, bottom: 1800 });
  assert.equal(pinned.pinned, true); assert.equal(pinned.top, 70); assert.equal(pinned.left, 4);
  assert.ok(pinned.progress > 0 && pinned.progress < 1);
  const end = getAirdropViewport({ ...base, top: -1400, bottom: 700 });
  assert.equal(end.pinned, false); assert.equal(end.top, 1326); assert.equal(end.progress, 1);
  const landscape = getAirdropViewport({ ...base, width: 844, viewportHeight: 390, headerBottom: 65, top: -100, bottom: 1000 });
  assert.equal(landscape.height, 325); assert.equal(landscape.top, 65);
  assert.match(moduleSource, /querySelector\("\.public-header"\)/);
  assert.match(moduleSource, /visualViewport\?\.addEventListener\("resize"/);
  assert.match(moduleSource, /airdrop-reduced-motion/);
});

test("cargo centre starts by the moving ramp and ends on the scene-relative landing point", () => {
  for (const mobile of [false, true]) {
    const geometry = { sceneHeight: mobile ? 750 : 850, rampTop: mobile ? 315 : 230, rampHeight: 26, packageTop: mobile ? 210 : 140, packageHeight: mobile ? 310 : 510 };
    const release = getAirdropSceneState(.43, mobile);
    const late = getAirdropSceneState(1, mobile);
    const releaseOffset = getAirdropPackageOffset(release, geometry, mobile);
    const landOffset = getAirdropPackageOffset(late, geometry, mobile);
    const center = (s, offset) => offset + geometry.packageTop + geometry.packageHeight * .64 * s.packageScale;
    assert.ok(Math.abs(center(release, releaseOffset) - (geometry.rampTop + release.cargoY * geometry.sceneHeight / 100 + geometry.rampHeight)) < 1);
    assert.ok(Math.abs(center(late, landOffset) - geometry.sceneHeight * (mobile ? .77 : .74)) < 1);
    assert.ok(center(late, landOffset) > center(release, releaseOffset));
  }
  assert.match(moduleSource, /data-airdrop-skip/);
  assert.match(styles, /min-height:44px/);
});
