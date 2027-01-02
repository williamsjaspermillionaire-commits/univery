import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const css = readFileSync(new URL("../src/account-layout.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
test("account layout overrides are loaded after existing visual layers", () => {
  const file = '/src/account-layout.css';
  assert.equal(html.split(file).length, 2);
  assert.ok(html.indexOf(file) > html.indexOf('/src/customer-dashboard.css'));
});
test("account layout selectors are scoped to customer sign-in and registration only", () => {
  const rules = css.match(/[^{}]+(?=\{)/g).filter(x => !x.trim().startsWith("@media"));
  for (const selector of rules) {
    assert.match(selector, /\.auth-shell(?::is\(\[data-auth-screen="login"\],\[data-auth-screen="register"\]\)|\[data-auth-screen="register"\])/);
  }
});
test("form-first layout supports natural scrolling, readable inputs and reduced motion", () => {
  assert.match(css, /height: auto !important/);
  assert.match(css, /overflow: visible !important/);
  assert.match(css, /font-size: 16px !important/);
  assert.match(css, /min-height: 44px/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /\[aria-invalid="true"\]/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /prefers-color-scheme: dark/);
});
