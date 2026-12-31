import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../public/theme.js", import.meta.url), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const auth = await readFile(new URL("../src/auth.js", import.meta.url), "utf8");
const publicHome = await readFile(new URL("../src/public-home.js", import.meta.url), "utf8");
const admin = await readFile(new URL("../src/admin-access.js", import.meta.url), "utf8");
const customer = await readFile(new URL("../app.js", import.meta.url), "utf8");
const css = await readFile(new URL("../src/public-home.css", import.meta.url), "utf8");
const pwa = await readFile(new URL("../public/pwa.css", import.meta.url), "utf8");
const authCss = await readFile(new URL("../design-system.css", import.meta.url), "utf8");

function boot({ stored = null, adminStored = null, dark = false, oldSafari = false, noStorage = false } = {}) {
  const values = new Map([["univery.appearance.v1", stored], ["univery.admin.theme", adminStored]]);
  const controls = [{ value: "light", matches: (selector) => selector === "[data-univery-theme-select]" }];
  const root = { dataset: {}, style: {} };
  const meta = {};
  const listeners = {};
  const media = { matches: dark };
  media[oldSafari ? "addListener" : "addEventListener"] = oldSafari
    ? (callback) => { listeners.media = callback; }
    : (event, callback) => { assert.equal(event, "change"); listeners.media = callback; };
  const document = {
    documentElement: root,
    querySelector(selector) { assert.equal(selector, 'meta[name="theme-color"]'); return { setAttribute: (name, value) => { meta[name] = value; } }; },
    querySelectorAll: () => controls,
    addEventListener: (event, callback) => { listeners[event] = callback; }
  };
  const window = {
    localStorage: {
      getItem(key) { if (noStorage) throw new Error("blocked"); return values.get(key) ?? null; },
      setItem(key, value) { if (noStorage) throw new Error("blocked"); values.set(key, value); }
    },
    matchMedia: () => media,
    addEventListener: (event, callback) => { listeners[event] = callback; }
  };
  vm.runInNewContext(source, { window, document }, { filename: "theme.js" });
  return { controller: window.UNIVERY_THEME, values, root, meta, controls, listeners,
    setSystemDark(value) { media.matches = value; listeners.media(); } };
}

test("first paint follows OS; saved preference is distinct from actual palette", () => {
  for (const dark of [true, false]) {
    const t = boot({ dark });
    assert.equal(t.controller.getPreference(), "system");
    assert.equal(t.root.dataset.themePreference, "system");
    assert.equal(t.root.dataset.theme, dark ? "dark" : "light");
    assert.equal(t.root.style.colorScheme, t.root.dataset.theme);
    assert.equal(t.meta.content, dark ? "#171816" : "#F7F7F2");
    assert.equal(t.controls[0].value, "system");
  }
});

test("System follows a live OS theme change; manual themes ignore it", () => {
  const t = boot({ dark: false, oldSafari: true });
  t.setSystemDark(true);
  assert.equal(t.root.dataset.theme, "dark");
  t.controller.setPreference("light");
  t.setSystemDark(true);
  assert.equal(t.root.dataset.theme, "light");
  assert.equal(t.values.get("univery.appearance.v1"), "light");
  t.controller.setPreference("system");
  assert.equal(t.root.dataset.theme, "dark");
  t.setSystemDark(false);
  assert.equal(t.root.dataset.theme, "light");
  assert.equal(t.values.get("univery.appearance.v1"), "system");
});

test("manual preference survives reload and migrates the legacy admin choice", () => {
  const t = boot({ stored: "dark", dark: false });
  assert.equal(t.root.dataset.theme, "dark");
  const legacy = boot({ adminStored: "dark", dark: false });
  assert.equal(legacy.root.dataset.theme, "dark");
  assert.equal(legacy.values.get("univery.appearance.v1"), "dark");
  const canonical = boot({ stored: "light", adminStored: "dark", dark: true });
  assert.equal(canonical.root.dataset.theme, "light");
});

test("storage-disabled Safari/private mode still switches and updates accessible select", () => {
  const t = boot({ dark: false, noStorage: true });
  t.controls[0].value = "dark";
  t.listeners.change({ target: t.controls[0] });
  assert.equal(t.controller.getPreference(), "dark");
  assert.equal(t.root.dataset.theme, "dark");
  assert.match(t.controller.optionsMarkup(), /value="dark" selected/);
  assert.equal(t.root.style.colorScheme, "dark");
  t.controller.setPreference("invalid");
  assert.equal(t.root.dataset.theme, "light");
});

test("sync shared preference across tabs", () => {
  const t = boot({ stored: "light" });
  t.values.set("univery.appearance.v1", "dark");
  t.listeners.storage({ key: "univery.appearance.v1" });
  assert.equal(t.root.dataset.theme, "dark");
  assert.equal(t.controls[0].value, "dark");
});

test("every entry point uses one pre-paint theme controller and public System isn't treated as dark", () => {
  assert.ok(html.indexOf('src="/theme.js"') < html.indexOf('rel="stylesheet"'));
  for (const s of [auth, publicHome, admin, customer]) {
    assert.match(s, /data-univery-theme-select/);
    assert.match(s, /UNIVERY_THEME/);
  }
  assert.doesNotMatch(css, /data-theme="system"/);
  assert.match(css, /\.public-site \.public-button-lime[^{]*\{color:#151515!important/);
  assert.match(pwa, /html\[data-theme="dark"\] \.univery-install-prompt/);
  assert.match(authCss, /html\[data-theme="dark"\] \.auth-card-inner input/);
});
