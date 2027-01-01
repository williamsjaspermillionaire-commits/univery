# Customer dashboard QA

Base commit: `9e7b2a9301b18b1bd04159bfa88b6e1a011b3160`.

All account, catalogue, address, order and payment tests use synthetic fixtures. External requests are blocked. No production account or payment was used. Store/product artwork fallbacks reflect missing fixture images; screenshots do not represent live merchants.

## Evidence

- [Before desktop](before-1440.jpg), [before mobile](before-390.jpg): baseline source with a single-store fixture, showing the old hero/map-first structure.
- [After desktop](after-1440-light.jpg), [tablet dark](after-820-dark.jpg), [mobile light](after-390-light.jpg), [small mobile dark](after-320-dark.jpg): new structure with a synthetic multi-store catalogue and active order. Before/after fixtures differ in volume so these compare hierarchy, not catalogue content.
- [Mobile store pagination](store-pagination-mobile.png): the actual second-page controls and range.
- [History page 10](orders-page-10-mobile.jpg): six older orders, reached through a server request with offset 54. Synthetic total: 60 history orders plus one active order.
- [Favicon](../../public/univery-favicon.png): prepared lime U icon; its 32px dimensions and successful browser decode are checked. Apple and install icons are checked at 180/192/512px.

## Commands

```sh
npm test
VITE_SUPABASE_URL=https://univery-qa.invalid VITE_SUPABASE_PUBLISHABLE_KEY=qa-local-regression-token npm run build
npm run preview -- --port 4917 --strictPort
QA_SCREENSHOTS=qa/customer-dashboard python -u qa/customer_dashboard_regression.py -f
QA_CHROMIUM=/usr/lib/chromium/chromium QA_ENGINE=chromium QA_NATIVE_ENGINE_ONLY=1 python -u qa/browser_regression.py -f
node qa/pwa-build-regression.mjs
```

The test token is an invented fixture string. Python Playwright and system Chromium are required. This run used `--bypass-lock` for a second project preview on port 4917 while an existing process remained on 4920; no permission or security control was bypassed.

The new browser checks cover 320/390/820/1440px, light/dark themes, no horizontal overflow, all paged cards remaining visible, current/next/last pages, sorting, filters, keyboard focus, local menu search, return from product detail, map open/close, order detail outside the first page, history beyond 50 rows, failure/retry and favicon decode. Node tests also cover invalid pages, account mismatch, exact counts, stable ordering and empty/shrinking results. Existing workflow tests cover onboarding, checkout/provider error, logout, partner workspaces, staff/guest boundaries, mobile themes, aircraft accessibility and PWA resources.

## Limits

Catalogue/menu pages use the existing catalogue snapshot; order pages use Supabase ranges and counts. Live RLS execution, real payment credentials, social caches and hardware GPU rendering were not reverified by these isolated checks. There are no new migrations, packages, secrets or environment changes. The build retains its existing large-bundle advisory.

The public source review and design decisions are documented in [customer-dashboard-research.md](../../docs/customer-dashboard-research.md).

## Final recorded results

- Complete Node suite: **351 passed, 0 failed**.
- Production build: **passed**, existing bundle-size warning only.
- New browser regressions against the production bundle: **4 passed** (27.956 seconds).
- Existing browser workflow suite against the production bundle: **8 passed** (44.406 seconds).
- Built PWA regression suite: **2 passed**.
- Whitespace/diff checks: **passed**.

An initial test import exposed the helper unittest class to discovery and tried to launch an uninstalled Playwright browser; the harness now references it through its module and launches installed Chromium explicitly. A synthetic 503 fixture initially triggered the SDK's automatic retry delay, so the deterministic error/retry check uses a non-retried 400 response. No production error was hidden or bypassed.

Automatic review rejected a service-worker upload because of its pre-existing Firebase client key. That file is unchanged in this PR. Fresh icon filenames provide the branding update without uploading the configuration.
