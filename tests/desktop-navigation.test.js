import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const design = await readFile(new URL("../design-system.css", import.meta.url), "utf8");

test("desktop navigation follows the active role and marks the current page", () => {
  assert.match(app, /const items = navItems\[data\.mode\] \|\| navItems\.customer/);
  assert.match(app, /function renderNavItem\(item\)/);
  assert.match(app, /aria-current="page"/);
  assert.match(app, /class="desktop-navigation" aria-label="Primary navigation"/);
  assert.match(app, /customer: \["explore", "Explore campus"\]/);
  assert.match(app, /merchant: \["store", "Manage store"\]/);
  assert.match(app, /rider: \["deliveries", "My deliveries"\]/);
  assert.match(app, /ambassador: \["campaigns", "View campaigns"\]/);
  assert.match(app, /admin: \["overview", "Operations"\]/);
  assert.doesNotMatch(app, /class="side-nav" aria-label="Main navigation"/);
});

test("the floating header keeps existing campus, commerce and account actions connected", () => {
  assert.match(app, /App\.toggleCampus\(\)/);
  assert.match(app, /App\.searchFor\(this\.value\)/);
  assert.ok(app.includes("App.setPage(\\'activity\\')"));
  assert.match(app, /App\.openCart\(\)/);
  assert.match(app, /App\.setMode\(this\.value\)/);
  assert.match(app, /App\.openSupport\(\)/);
  assert.match(app, /App\.signOut\(\)/);
  assert.match(app, /App\.openAdminConsole\(\)/);
});

test("desktop capsules are separate and the mobile layout hides the desktop navigation", () => {
  assert.match(design, /\.topbar\{[^}]*background:transparent!important/);
  assert.match(design, /\.topbar-inner \.brand\{[^}]*border-radius:999px/);
  assert.match(design, /\.desktop-navigation\{[^}]*border-radius:999px/);
  assert.match(design, /\.desktop-nav-link\.active\{/);
  assert.match(design, /\.nav-cta\{[^}]*background:var\(--lime\)/);
  assert.match(design, /@media\(max-width:760px\)\{[\s\S]*?\.desktop-navigation\{display:none\}/);
  assert.match(app, /class="bottom-nav" aria-label="Mobile navigation"/);
});
