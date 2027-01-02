# P0 partner summaries — verification

Feature branch: `feat/v3-roadmap-p0`, based on main `914e873cc9b722f946d6accac4123c6ace9a027f`.

The new read-only RPCs calculate summaries independently of the 60-row partner history snapshot and 1,000-row API result limit. They retain SECURITY INVOKER, explicit authenticated/approved/active-role checks, store ownership/assigned-rider filtering, empty search paths and existing RLS. No production DDL or data writes were performed. Connected-project inspection read schema/function metadata only.

## PostgreSQL integration checks

`node qa/partner_summaries_db_regression.mjs` uses only the dedicated `univery-v3-p0-db` container, based on PostgreSQL 17 Alpine, with networking disabled. It refuses an unexpected container/image. Its synthetic schema, migration and assertions run in one transaction and roll back. It never uses a hosted DB URL.

The fixture exercises:

- 75 paid completed orders (above the old 60-row UI cap), 1,005 products (above the API row cap), exact gross/commission/net and rider fee sums.
- Active, rejected, cancelled, refunded, unpaid and future orders; inactive/signed-out users; wrong-role requests; another merchant's store; a second store belonging to the same merchant.
- Current stock quantities, reserved units, top sellers, empty sales periods and reporting-day independence from the database session timezone.
- Anonymous EXECUTE revocation and no SECURITY DEFINER/RLS bypass in the new RPCs.

This validates the actual new SQL in PostgreSQL against a representative isolated ownership/RLS fixture. It is not a claim that all historical migrations or production policies were replayed in that fixture.

## Application checks

`tests/partner-operational-summaries.test.mjs` covers complete response validation, safe-integer monetary arithmetic, incorrect store context, provider errors, 75-order totals rendered alongside a 60-order snapshot, unavailable-summary handling, and a late response after switching roles.

`qa/partner_summary_regression.py` uses local browser fixtures with external requests blocked. Merchant summary data represents the same 75-order/1,005-product synthetic scenario; history shows only 60 records. These are not production account screenshots.

- [Baseline merchant](before-merchant-1440.jpg)
- [Updated desktop merchant](merchant-1440.jpg)
- [Updated mobile merchant](merchant-390.jpg)
- [Missing summary / retry](summary-error-390.jpg)
- [Rider gross fees](rider-390.jpg)

## Reproduction

```sh
docker --host=unix:///var/run/docker.sock run --detach --name univery-v3-p0-db --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
node qa/partner_summaries_db_regression.mjs
npm test
VITE_SUPABASE_URL=https://univery-qa.invalid VITE_SUPABASE_PUBLISHABLE_KEY=qa-local-regression-token npm run build
npm run preview -- --port 4917 --strictPort
QA_SCREENSHOTS=qa/partner-summaries python -u qa/partner_summary_regression.py -f
node qa/pwa-build-regression.mjs
```

The fixture string is not a provider credential. If the named container already exists, reuse it rather than replacing an unrelated container. Existing tests use system Chromium and Python Playwright. A local second preview may require Vite's `--bypass-lock` on a different available port.

## Rollout and definitions

The reviewed migration must be applied before enabling these RPC-backed totals in production. Until then, totals fail closed with an unavailable/retry state; they do not fall back to misleading snapshot sums. Recent history remains available and is explicitly labeled. A later roadmap item adds backend pagination to partner lists.

“Today” is the Africa/Lagos calendar day for this campus deployment. Sales periods use order creation time and exclude future rows. Gross/net item totals cover currently paid fulfilled orders; refunded payment states are excluded. Net item sales are not a bank/payout balance. Rider delivery fees are gross fees on currently paid fulfilled orders, not verified rider earnings. Payout records remain the separately labeled admin ledger. Catalogue inventory is current rather than period-filtered. Monetary sums travel as decimal kobo strings and are rejected for display if unsafe to represent accurately.

## Recorded results

- Complete Node suite: 357 passed, zero failed.
- New summary browser cases against the production bundle: 2 passed (desktop/mobile, errors/retry and rider fees).
- Production build and 2 built-PWA checks passed.
- PostgreSQL integration assertions passed, including auth/ownership, timezone independence and reporting boundaries.
