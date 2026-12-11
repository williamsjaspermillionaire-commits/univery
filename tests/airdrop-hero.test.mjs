import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { getAirdropSceneState } from "../src/airdrop-timeline.mjs";

const moduleSource = await readFile(new URL("../src/airdrop-hero.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/airdrop-hero.css", import.meta.url), "utf8");
const home = await readFile(new URL("../src/public-home.js", import.meta.url), "utf8");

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
  assert.match(moduleSource, /Parachute deployed/);
  assert.match(moduleSource, /model-viewer/);
  assert.match(moduleSource, /cdn\.mint\.gg\/owned-artifacts/);
  assert.match(moduleSource, /camera-orbit/);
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
});

test("CC0 model and Apache viewer credits are visible on the website", () => {
  assert.ok(moduleSource.includes("Mint · CC0 1.0"));
  assert.ok(moduleSource.includes("Apache-2.0"));
  assert.ok(moduleSource.includes("creativecommons.org/publicdomain/zero/1.0/"));
});
