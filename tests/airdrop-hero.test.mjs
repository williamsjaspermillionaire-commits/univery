import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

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
  assert.match(moduleSource, /airdrop-package-y/);
  assert.match(moduleSource, /Parachute deployed/);
  assert.match(moduleSource, /model-viewer/);
  assert.match(moduleSource, /cdn\.mint\.gg\/owned-artifacts/);
  assert.match(moduleSource, /cameraOrbit/);
  assert.match(moduleSource, /PARACHUTE_MODEL/);
  assert.match(moduleSource, /data-model-src/);
  assert.match(moduleSource, /airdrop-parachute-ready/);
  assert.match(moduleSource, /Delivery, made simple/);
  assert.match(styles, /height:360vh/);
});

test("airdrop hero adapts to small screens and reduced-motion preferences", () => {
  assert.match(styles, /@media\(max-width:760px\)/);
  assert.match(styles, /@media\(max-width:380px\)/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
  assert.match(moduleSource, /airdrop-reduced-motion/);
  assert.match(styles, /\.univery-airdrop-aircraft/);
  assert.match(styles, /airdrop-model-fallback/);
});
