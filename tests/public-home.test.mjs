import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/public-home.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/public-home.css", import.meta.url), "utf8");
const auth = await readFile(new URL("../src/auth.js", import.meta.url), "utf8");
const metadata = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("public navigation routes to separate pages and adapts account actions for logged-out visitors", () => {
  for (const route of ["/", "/explore", "/partners", "/about", "/help"]) {
    assert.ok(source.includes(`"${route}"`), `Missing public route ${route}`);
  }
  assert.match(source, /aria-current="page"/);
  assert.match(source, /data-public-auth="login"/);
  assert.match(source, /data-public-auth="register"/);
  assert.match(source, /public-nav/);
  assert.match(styles, /background:#3e3f3c/);
});

test("separate pages cover exploration, services, partner applications, campus coverage and FAQs without sample merchants", () => {
  for (const heading of ["function servicesContent", "function stepsContent", "function partnersContent", "function coverageContent", "function faqContent"]) {
    assert.ok(source.includes(heading), `Missing homepage content: ${heading}`);
  }
  for (const role of ["merchant", "rider", "influencer"]) {
    assert.match(source, new RegExp(`data-public-role="${role}"`));
  }
  assert.match(source, /Applications are reviewed/);
  assert.match(source, /Availability varies by active delivery zone/);
  assert.match(source, /What is UNIVERY\\?/);
  assert.match(source, /Is registration free\\?/);
  assert.doesNotMatch(source, /The Trench Kitchen|Jollof rice|Campus Bites/);
  assert.match(source, /updatePageMetadata\(page\)/);
});

test("public copy explains the customer and partner journeys without promising unverified availability", () => {
  for (const phrase of [
    "available payment methods and applicable charges",
    "participating businesses and active availability",
    "wait for review before rider access is granted",
    "customer and partner activity tied to one account",
    "The catalogue reflects what is actually approved and available"
  ]) {
    assert.ok(source.toLowerCase().includes(phrase.toLowerCase()), `Missing clear public explanation: ${phrase}`);
  }
  assert.match(source, /public-principle-grid/);
  assert.match(source, /public-partner-steps/);
  assert.match(source, /public-help-card/);
});

test("homepage animations reveal content progressively while respecting reduced motion", () => {
  assert.match(source, /IntersectionObserver/);
  assert.match(source, /prefers-reduced-motion: reduce/);
  assert.match(source, /public-reveal-pending/);
  assert.match(styles, /@keyframes public-photo-breathe/);
  assert.match(styles, /@keyframes public-float/);
  assert.match(styles, /@media\(prefers-reduced-motion:reduce\)/);
});

test("unauthenticated visitors see the public homepage while existing sessions keep the auth activation path", () => {
  assert.match(auth, /else startPreview\(\)/);
  assert.match(auth, /if \(data\.session\?\.user && !state\.recoveryFlow\)[\s\S]*?await activate\(data\.session\.user\)/);
  assert.match(auth, /window\.UNIVERY_OPEN_AUTH =/);
  assert.match(source, /window\.UNIVERY_OPEN_AUTH\?\.\(button\.dataset\.publicAuth/);
  assert.match(auth, /openPendingPartnerProfile\(identity\)/);
  assert.match(metadata, /og:title/);
  assert.match(metadata, /twitter:card/);
});
