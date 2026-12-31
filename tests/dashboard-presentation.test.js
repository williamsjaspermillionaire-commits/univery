import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";

const source = name => readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
const admin = source("admin-access.js");
const partner = source("partner-workspaces.js");
const css = source("admin.css");
const esc = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const markupFunction = (source, signature, name, globals = {}) =>
  vm.runInNewContext(source.split("\n").find(line => line.startsWith(signature)) + "\n" + name, { esc, ...globals });

test("admin tables retain visible labels, semantic headers and keyboard scroll region", () => {
  const table = markupFunction(admin, "function tbl(", "tbl");
  const html = table(["Order", "Status", "Created"], ["<tr><td>SYNTHETIC</td><td>ready</td><td>2027-01-01</td></tr>"]);
  assert.match(html, /<label class="admin-table-field">Search records<input/);
  assert.match(html, /<label class="admin-table-field" >Status<select/);
  assert.match(html, /<label class="admin-table-field" >Date<input/);
  assert.match(html, /<th scope="col">Created<\/th>/);
  assert.match(html, /class="table-wrap" tabindex="0" role="region" aria-label="Records table"/);
  assert.match(html, /role="status">1 records/);
  assert.match(html, /Scroll across the table/);
  assert.match(html, /data-admin-table="admin-table-/);
  assert.match(html, /class="empty admin-filter-empty" hidden/);
  const noStatus = table(["Name"], ["<tr><td>Test</td></tr>"]);
  assert.match(noStatus, /<label class="admin-table-field" hidden>Status<select[^>]+hidden/);
  assert.match(noStatus, /<label class="admin-table-field" hidden>Date<input[^>]+hidden/);
  assert.match(table(["Order"], []), /No records yet/);
});

test("admin mobile tables retain real table rows and headings, hide filtered rows and closed menu", () => {
  assert.match(css, /\.table-wrap thead\{display:table-header-group!important\}/);
  assert.match(css, /\.table-wrap tbody\{display:table-row-group!important\}/);
  assert.match(css, /\.table-wrap tr:not\(\[hidden\]\)\{display:table-row!important/);
  assert.match(css, /\.table-wrap tr\[hidden\]/);
  assert.match(css, /\.admin-menu-overlay:not\(\.open\)\{display:none!important\}/);
});

test("partner nav exposes selected page and preserves action handler and status copy", () => {
  const shell = markupFunction(partner, "function shell(", "shell", {
    state: { page: "deliveries", online: true, business: { is_open: true } },
    window: { App: { isRiderLocationSharing: () => false } }
  });
  const html = shell("rider", "Test Rider", "Mock data only", "<section>Mock body</section>");
  assert.match(html, /<nav class="partner-tabs" aria-label="Rider workspace">/);
  assert.match(html, /class="active" aria-current="page" onclick="Partner.go\('deliveries'\)">Deliveries/);
  assert.match(html, /Online · GPS off/);
  assert.match(html, /onclick="Partner.toggleOnline\(\)"/);
  assert.match(html, /Start live GPS sharing/);
  assert.match(shell("merchant", "Mock store", "", ""), /Store open/);
  assert.match(partner, /aria-busy="true"><div class="partner-skeleton" role="status"><p class="partner-loading-label">Loading your workspace…/);
  assert.match(partner, /<section class="partner-error" role="alert"><h2>Workspace could not load/);
});
