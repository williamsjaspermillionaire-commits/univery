import test, { before } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
let html, css, app, partner, admin, auth;

before(async () => {
  [html, css, app, partner, admin, auth] = await Promise.all([
    readFile(new URL("index.html", root), "utf8"),
    readFile(new URL("src/ui-components.css", root), "utf8"),
    readFile(new URL("app.js", root), "utf8"),
    readFile(new URL("src/partner-workspaces.js", root), "utf8"),
    readFile(new URL("src/admin-access.js", root), "utf8"),
    readFile(new URL("src/auth.js", root), "utf8")
  ]);
});

test("shared Uiverse-inspired controls load after the existing website styles", () => {
  assert.ok(html.indexOf('href="/src/ui-components.css"') > html.indexOf('href="/src/admin.css"'));
  assert.match(css, /krlozCJ_blue-dodo-17/);
  assert.match(css, /adamgiebl_new-lionfish-4/);
  assert.match(css, /adamgiebl_ordinary-impala-4/);
  assert.match(css, /Galaxy is MIT licensed/);
  assert.match(css, /var\(--u-lime\)/);
});

test("customer, partner and admin action helpers share the tactile button recipe", () => {
  assert.match(app, /class="btn univery-ui-button /);
  assert.match(partner, /class="partner-btn univery-ui-button /);
  assert.match(admin, /class="btn univery-ui-button /);
  assert.match(css, /\.univery-ui-button:active:not\(:disabled\)/);
});

test("shared interactive components retain visible keyboard focus and reduced motion", () => {
  assert.match(css, /\.univery-ui-button:focus-visible/);
  assert.match(css, /\.partner-form input:focus-visible/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.loading-skeleton,[\s\S]*?animation: none !important/);
});

test("account settings rows use readable theme-aware surfaces in dark mode", () => {
  assert.match(css, /\.settings-section button\s*\{\s*background: var\(--u-surface\) !important/);
  assert.match(css, /html\[data-theme="dark"\] \.settings-section button strong/);
  assert.match(css, /html\[data-theme="dark"\] \.settings-section button small/);
  assert.match(css, /html\[data-theme="system"\] \.settings-section button strong/);
});

test("account loading screen has an accessible status and responsive branded indicator", () => {
  assert.match(auth, /class="auth-loading-content" role="status" aria-live="polite"/);
  assert.match(auth, /class="auth-loading-progress" aria-hidden="true"/);
  assert.match(css, /\.auth-shell\[data-auth-screen="loading"\]/);
  assert.match(css, /\.auth-shell\[data-auth-screen="loading"\] \.auth-card\s*\{[\s\S]*?display: grid !important/);
  assert.match(css, /\.auth-loading-ring/);
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*?\.auth-loading-progress span/);
});
