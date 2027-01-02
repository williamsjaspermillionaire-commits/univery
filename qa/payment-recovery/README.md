# Payment recovery and reconciliation

Roadmap 03, implemented locally. No Paystack credentials were configured, no live charge/verification was sent, no production schema was changed. The new migration must precede the endpoints/UI in a reviewed release.

## Behavior

Customers can check payment without opening checkout. Each request resolves an owned order/reference server-side and verifies the provider's exact reference, NGN currency and safe integer amount. A local successful attempt is still verified; already finalized paid/refunded orders do not replay finalization. Unconfirmed and unknown provider states remain unpaid. Successful mismatches or failed finalization require review. The existing protected finalizer remains the only path to mark paid, including its cancelled-order refund review behavior. A failed local attempt with a later successful charge is deliberately escalated; no forced status rewrite is introduced.

Finance staff get a server-paginated, searchable queue (25 attempts/page) with pending, unsuccessful, successful and needs-attention filters. It flags order mismatches, stale attempts, interrupted checks, provider outages, paid/order discrepancies and cancelled paid orders needing refund review. Counts are page counts, not global financial totals. Refund processing still requires the existing separate refund workflow and actual transfer reference.

The admin endpoint authenticates the caller and invokes the finance authorization RPC with the caller's JWT, before using privileged verification helpers. Only sanitized verification outcomes are persisted in a private audit table. Atomic transaction locking throttles repeated reference checks to one per 30 seconds. Provider request timeout is 12 seconds. Responses are not cached and do not expose provider/database error details, card details, access codes or checkout URLs. The queue cannot find unknown provider-only references: those still require provider-console investigation.

## Validation

- Full Node suite: 378 passed, including nine behavioral payment recovery/endpoint authorization cases. Exact charge, pending/failed/reversed/unknown responses, reference/currency/amount mismatch, changed ownership, unavailable provider, idempotent existing fulfilment, lost audit, ambiguous inputs and finance denial are covered.
- `node qa/payment_recovery_db_regression.mjs`: PostgreSQL 17 fixture passed for page boundaries, literal searches, exception classification, role/inactive/anonymous denial, private audit grants, throttling and idempotent audit settlement. Fixture transaction rolled back in the dedicated isolated QA container; historical production migrations are not replayed in this minimal fixture.
- `QA_SCREENSHOTS=qa/payment-recovery python qa/payment_recovery_browser.py`: customer and finance flows at 390/dark and 1440/light, screenshots alongside this file. Synthetic API only. Verifies no checkout initialization from status check, filters, next/previous, provider feedback and a reduced-motion regression: the admin transition overlay must be hidden rather than left as a static beam.
- Production build, PWA build checks and existing eight browser workflows are recorded with the release checks. No live provider or money movement is claimed.

## Operator checks before enabling

Review/apply `20270102063659_v3_payment_recovery_and_reconciliation.sql`, deploy the code to preview with authorized sandbox configuration, and test interrupted checkout, signed callback, delayed webhook, duplicate webhook, cancellation race, provider outage and mismatched charge. Reconcile provider sandbox totals against database orders/refunds. Confirm function runtime/network limits permit the bounded verification request and audit calls. Validate finance-only access with a separate non-finance staff account. Never test charges using a production customer or live-money credential.
