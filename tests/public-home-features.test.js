import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const home = await readFile(new URL("../src/public-home.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/public-home.css", import.meta.url), "utf8");

test("public homepage explains current location-aware delivery and rider verification", () => {
  assert.match(home, /Location-aware discovery/);
  assert.match(home, /Assigned rider photo/);
  assert.match(home, /Pickup &amp; delivery PINs/);
  assert.match(home, /Use order PIN checks/);
});

test("public homepage includes a public tech learning enquiry form", () => {
  assert.match(home, /id="public-tech-form"/);
  assert.match(home, /Cybersecurity &amp; ethical hacking/);
  assert.match(home, /Web development/);
  assert.match(home, /Networking &amp; ICT/);
  assert.match(home, /Data analysis/);
  assert.match(home, /Cloud computing &amp; DevOps/);
  assert.match(home, /wa\.me\/2347077812780/);
  assert.match(home, /WhatsApp opens with your details filled in/);
});

test("homepage has cinematic matrix rain, scan sweep and animated signal ticker", () => {
  assert.match(home, /public-matrix-rain/);
  assert.match(home, /public-hero-scan/);
  assert.match(home, /public-signal-ticker/);
  assert.match(styles, /@keyframes univery-matrix-fall/);
  assert.match(styles, /@keyframes univery-scan-sweep/);
  assert.match(styles, /@keyframes univery-ticker-scroll/);
});

test("homepage animation is CSS-only, responsive and respects reduced motion", () => {
  assert.match(styles, /@keyframes univery-card-hover/);
  assert.match(styles, /@keyframes univery-orbit-spin/);
  assert.match(styles, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(styles, /@media\(max-width:560px\)/);
});

test("homepage adds an interactive lightweight particle field and tactile card motion", () => {
  assert.match(home, /public-particle-canvas/);
  assert.match(home, /requestAnimationFrame/);
  assert.match(home, /pointermove/);
  assert.match(home, /visibilitychange/);
  assert.match(styles, /mix-blend-mode:screen/);
  assert.match(styles, /--tilt-x/);
  assert.match(styles, /--magnetic-x/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});
test("homepage adds a layered holographic route HUD without external animation dependencies", () => {
  assert.match(home, /public-hero-hud/);
  assert.match(home, /public-hud-orbit/);
  assert.match(home, /public-hud-route/);
  assert.match(home, /UNIVERY NETWORK/);
  assert.match(styles, /univery-route-flow/);
  assert.match(styles, /univery-hud-float/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});

test("mobile hero image overlays never compete for the same corner", () => {
  assert.match(styles, /\.public-hero-hud \.public-hud-chip\{display:none!important\}/);
  assert.match(styles, /\.public-hero-location\{top:10px!important/);
  assert.match(styles, /\.public-hero-label\{left:10px!important;right:10px!important;bottom:10px!important/);
  assert.match(styles, /max-width:calc\(100% - 20px\)/);
});

test("homepage unfolds a scroll-led order story with an evolving route scene", () => {
  assert.match(home, /public-scroll-story/);
  assert.match(home, /data-story-step="0"/);
  assert.match(home, /data-story-step="1"/);
  assert.match(home, /data-story-step="2"/);
  assert.match(home, /illustrative walkthrough, not a live order/);
  assert.match(home, /public-scroll-progress/);
  assert.match(home, /IntersectionObserver/);
  assert.match(styles, /\.public-story-stage\[data-active-step="2"\]/);
  assert.match(styles, /position:sticky/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});


test("homepage includes progressive page transitions, kinetic typography and pointer-responsive depth", () => {
  assert.match(home, /--public-tilt-x/);
  assert.match(home, /--public-pointer-x/);
  assert.match(home, /pointerleave/);
  assert.match(styles, /@view-transition\{navigation:auto\}/);
  assert.match(styles, /univery-page-in/);
  assert.match(styles, /univery-kinetic-headline/);
  assert.match(styles, /univery-route-dash/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});

test("homepage scroll reveals include the campus image, learning form, FAQ and final call to action", () => {
  assert.match(home, /\.public-about-image, \.public-about-copy, \.public-tech-copy, \.public-tech-form/);
  assert.match(home, /\.public-faq-list details/);
  assert.match(home, /\.public-final-inner > div/);
  assert.match(styles, /clip-path:inset\(0 0 0 100% round 22px\)/);
  assert.match(styles, /univery-caption-rise/);
  assert.match(styles, /univery-cta-arrive/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});


test("homepage integrates five credited, lazy-loaded free Unsplash photo categories", () => {
  assert.match(home, /public-photo-showcase/);
  assert.match(home, /public-photo-students/);
  assert.match(home, /public-photo-food/);
  assert.match(home, /public-photo-merchants/);
  assert.match(home, /public-photo-rider/);
  assert.match(home, /public-photo-market/);
  assert.equal((home.match(/loading="lazy" decoding="async"/g) || []).length >= 5, true);
  assert.match(home, /Photo by Vitaly Gariev/);
  assert.match(home, /Photo by Omar Maldonado/);
  assert.match(home, /Photo by Charles Puaud/);
  assert.match(home, /Unsplash License/);
  assert.match(styles, /\.public-photo-grid/);
  assert.match(styles, /@media\(max-width:560px\)/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});


test("homepage cinematic finishing pass animates photo parallax and story chapter transitions", () => {
  assert.match(home, /const photoCards = \[\.\.\.root\.querySelectorAll\("\.public-photo-card"\)\]/);
  assert.match(home, /visiblePhotoCards/);
  assert.match(home, /updatePhotoParallax/);
  assert.match(home, /--public-photo-parallax/);
  assert.match(home, /data-active-step="0"/);
  assert.match(home, /is-changing/);
  assert.match(styles, /univery-story-caption-swap/);
  assert.match(styles, /\.public-photo-card\.public-reveal-visible/);
  assert.match(styles, /@media\(max-width:760px\)/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});


test("public learning enquiry WhatsApp message is structured and source-labelled", () => {
  assert.match(home, /UNIVERY \\| TECH SKILL ENQUIRY/);
  assert.match(home, /APPLICANT DETAILS/);
  assert.match(home, /LEARNING PATH/);
  assert.match(home, /LEARNING GOAL/);
  assert.match(home, /Source: Public homepage/);
  assert.match(home, /Received: /);
  assert.match(home, /\\.join\("\\n"\)/);
  assert.doesNotMatch(home, /\\.join\("\\\\n"\)/);
});
