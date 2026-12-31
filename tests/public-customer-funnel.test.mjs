import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/public-home.js", import.meta.url), "utf8");
const context = vm.createContext({ document: { getElementById: () => null } });
vm.runInContext(source.replace(/^import .*;$/gm, "").replace("export function renderPublicHome", "function renderPublicHome") + "\nglobalThis.pageContent = pageContent;", context);
const home = context.pageContent("home");
const about = context.pageContent("about");
const explore = context.pageContent("explore");

test("discovery immediately follows the preserved hero fallback, then one concise journey and coverage", () => {
  const sections = ["public-hero public-wrap", "public-home-discover", "public-home-how", "public-section public-coverage", "public-home-partners", "public-tech-learning", "public-home-faq"];
  let previous = -1;
  for (const section of sections) {
    const next = home.indexOf(section);
    assert.ok(next > previous, section);
    previous = next;
  }
  assert.equal((home.match(/class="public-step"/g) || []).length, 3);
  assert.equal((home.match(/class="public-service-card(?:[^"]*)"/g) || []).length, 4);
  assert.match(home, /categories are not live listings/);
  assert.match(home, /active delivery zone/);
  assert.match(home, /href="\/explore">Explore campus/);
  assert.doesNotMatch(home, /public-scroll-story|public-photo-showcase/);
});

test("long-form story remains available on About and category details remain on Explore", () => {
  assert.match(about, /public-scroll-story/);
  assert.equal((about.match(/<figure class="public-photo-card/g) || []).length, 5);
  assert.match(about, /illustrative photographs/);
  assert.equal((explore.match(/class="public-service-card(?:[^"]*)"/g) || []).length, 4);
});

test("home preserves each partner route and WhatsApp form field without inventing availability", () => {
  for (const role of ["merchant", "rider", "influencer"]) assert.match(home, new RegExp('data-public-auth="register" data-public-role="' + role + '"'));
  for (const field of ["name", "contact", "skill", "level", "goal"]) assert.match(home, new RegExp('name="' + field + '"'));
  assert.match(home, /Continue to WhatsApp/);
  assert.match(home, /You choose whether to send them/);
  assert.match(home, /Each|Every partner application is reviewed/);
});
