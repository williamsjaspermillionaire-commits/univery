# Consent-aware push delivery

Local implementation of roadmap 02. No provider credentials were configured and no real notifications were sent. Production migration and worker deployment remain subject to review.

## Evidence

- `npm test`: 369 tests passed, including 12 sender/registration regressions.
- `node qa/notification_delivery_db_regression.mjs`: PostgreSQL 17 assertions and two concurrent claimers passed against the dedicated, synthetic, network-isolated `univery-v3-p0-db` container. Covers RLS/grants, explicit consent, category preferences, overnight/DST quiet hours, retries, expired registrations and stale leases.
- `QA_SCREENSHOTS=qa/notification-delivery python qa/notification_delivery_browser.py`: desktop 1440/light and mobile 390/dark pass. Screenshots show registered devices with sender unavailable. This mocks the device SDK; it does not test a real device push.
- Production Vite build and two PWA checks passed with a synthetic `.invalid` Supabase URL. Production dependency audit: zero known vulnerabilities.

## Review and deployment runbook

1. Review/apply `20270102062101_v3_notification_delivery_queue.sql` through the normal migration process. No historical inbox backfill is performed. Verify own-user policies against the deployed profile/role rules.
2. Configure server-only `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON`, and `UNIVERY_APP_ORIGIN`. The service account must belong to the same Firebase project as the web app and have FCM send permissions. Do not place service credentials in a VITE variable. Rotate credentials using the provider console.
3. Keep `NOTIFICATIONS_DELIVERY_ENABLED=false` until an operator configures and tests the authenticated GET/POST `/api/cron/dispatch-notifications` scheduler. This change does not create a scheduler or enable billing. Each invocation claims at most five jobs. Size schedule/runtime limits to actual provider latency and queue volume; monitor oldest pending age.
4. Use a dedicated consenting test account and test device. Register it through Profile, create an isolated inbox event, invoke the worker with its cron bearer credential, and verify one device notification, link, foreground/background behavior, revocation, quiet hours, expired token and provider retry. Do not use existing customer accounts for testing.
5. Enable the sender only after those checks. Readiness expires five minutes after the last successful heartbeat. Registration and availability remain separate UI states. An unavailable sender does not imply an unregistered device.

## Operational semantics

The queue is private and web-client writes are denied. Workers recheck account activity and consent immediately before sending. Five bounded attempts, three-minute leases, sanitized error codes and exponential retry protect the queue. Quiet hours defer without consuming a send attempt. Jobs older than 24 hours expire. An FCM `UNREGISTERED` token is disabled, not deleted. Explicit device registration can reactivate it.

`sent` / `last_accepted_at` means **FCM accepted the request**, not confirmed device delivery. Delivery is at least once at the provider boundary: an accepted request followed by a database acknowledgement failure may retry. Topic collapse limits duplicate pending messages; it is not an exactly-once guarantee. Push payloads contain generic text and a safe same-origin link; private order details remain inside the authenticated app.

To pause, disable the flag and scheduler. Inspect private queue status/age/error codes as an operator; do not log registration tokens, access tokens, service account JSON or provider response bodies. The existing inbox remains the durable source. Email delivery is not introduced by this worker. The existing Firebase service worker is unchanged.
