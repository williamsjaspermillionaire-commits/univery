import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { getAirdropSceneState } from "../src/airdrop-timeline.mjs";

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
