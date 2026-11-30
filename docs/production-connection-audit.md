# Production connection & completion audit

Last audited: 2026-11-30. This is an implementation checklist, not a claim that the whole product is complete. **Mark an item complete only after code/schema changes and a verification result.**

## Verified recently
- [x] Merchant product creation grant was missing; restored authenticated INSERT while retaining the owner-only RLS insert policy. Verified authenticated INSERT is granted and anon INSERT is not.
- [x] Product inventory initialization trigger verified to create inventory rows on product insertion.
- [x] Merchant product editing added via SECURITY DEFINER RPC with active approved merchant and store ownership checks; authenticated execute granted, anon execute denied. Product editing UI added and connected.
- [x] Production Vercel build for merchant store-description fix: READY.
- [x] Merchant store profile description form field now submits under `description` (was missing its `name`).
- [x] Payout history RPC is connected in partner workspace and payout entries are displayed without exposing payout private notes/bank details.
- [x] Delivery-submit and customer-confirm-delivery backend flow exists.
- [x] Push registration UI accurately warns that server-side push delivery is not active.
- [x] Public-table grants narrowed on selected sensitive tables to match existing RLS policies; SQL privilege verification returned no anon grants and only intended authenticated privileges. Customer-address CRUD was preserved/restored because the authenticated commerce service uses direct insert/update/delete protected by owner RLS.
- [x] Changes are tracked in GitHub migrations/source.

## P0 — Launch blockers
- [ ] Real-account registration, verification, login, reset and session-persistence E2E.
- [ ] Verify owner/admin account identity and provision it through secure procedure; do not create public admin registration.
- [ ] Customer checkout → Paystack test payment → webhook/verification → paid order, with duplicate/replay/failure/timeout tests.
- [ ] Merchant accepts/prepares/ready → rider claims/pickup → customer tracking → rider submits delivery → customer confirms; test with separate accounts.
- [ ] Confirm dispatch is atomic and prevents two riders claiming the same job.
- [ ] Confirm cancellation/refund lifecycle and stock reservation release on failure/expiry/cancel.
- [ ] Validate correct campus, service area, address pin, fees and route calculations; no fabricated map coordinates.
- [ ] Cross-account RLS/authorization tests for orders, addresses, chats, live locations, payments, partner profiles and admin data.
- [ ] Admin role/permission checks and live workflows QA.
- [ ] Production environment secrets/provider settings review; keep Paystack test mode until approved.

## P1 — Core marketplace
- [ ] Product images and secure storage uploads; rotate any exposed legacy Cloudinary secret before enabling.
- [x] Product editing (name, description, price) via owner-checked RPC and merchant UI.
- [ ] Category, image, deletion/archive and variants.
- [ ] Merchant inventory, reserved stock, stock ledger, availability, low-stock warnings.
- [ ] Merchant opening hours and campus delivery zones; enforce at browse/checkout.
- [ ] Search, filters, sorting, favorites and reviews verified against live catalog.
- [ ] Customer order history and order detail screens verified against live data.
- [ ] Realtime order updates and chat with cross-account testing.
- [ ] Support ticket replies, status, assignment and dispute evidence/resolution.
- [ ] Merchant and rider payout reconciliation; gross metrics must not be shown as net/withdrawable.
- [ ] Delivery location and route maps verified on mobile with denied/poor GPS and network recovery.

## P1 — Notifications
- [ ] Implement server-side push sender (Firebase Admin or a reviewed Web Push provider).
- [ ] Configure server credentials securely; never put service-account secrets in Vite.
- [ ] Trigger push for order, payment, rider assignment, chat and support events.
- [ ] Remove expired/invalid tokens and allow device-level unsubscribe.
- [ ] Test installed PWA and Android browser notification click-through.

## P2 — Growth/business modules
- [ ] Referral attribution and reward qualification/payout rules fully tested.
- [ ] Loyalty points, balance ledger and redemption.
- [ ] Group orders: invite, membership, contributions, expiry, payment and final checkout.
- [ ] Campus events and RSVP/attendance.
- [ ] Ambassador applications, campaign assignment, reporting and permissions.
- [ ] Promotion/discount lifecycle and abuse protection.
- [ ] Subscription plans/invoices/renewals/cancellation (only if product/business model approved).

## P2 — Admin & operations
- [ ] Merchant/rider/influencer application queue and secure review.
- [ ] Product/listing moderation.
- [x] Secure refund review RPCs, admin queue/status workflow and customer refund-status display/request for paid cancelled orders (pending authenticated E2E QA and production deployment).\n- [ ] Order disputes, broader cancellation policy, refund payment execution and reconciliation.
- [ ] Manual payouts with references and reconciliation.
- [ ] Campus/service-area/settings management.
- [ ] Analytics based on production data (not local demo counts).
- [ ] Fraud flags, audit trail, staff permissions and support workflows.

## P3 — Quality
- [ ] Mobile/tablet/desktop page-by-page QA; fix overflow, dialogs, keyboard and touch targets.
- [ ] Loading, empty, error, success and offline states for all live modules.
- [ ] Accessibility: focus, keyboard, contrast, labels and screen-reader semantics.
- [ ] Performance, image optimization, caching and query/index review.
- [ ] SEO/social metadata, sitemap and robots rules.
- [ ] Monitoring and safe runtime error reporting.
- [ ] Browser/PWA compatibility and recovery after interrupted requests.

## Current known caveats
- Vercel API deployment quota was reached (100 deployments/day); the latest merchant product editing UI commit has not yet been confirmed deployed. The latest confirmed READY production commit is `6d1721a5fdc0df4cd93e42d5a030d7abdf18cc63`. Avoid repeated deployment attempts until the quota window resets.
- Supabase advisor reports 31 RLS-enabled tables without policies; direct anon/authenticated table grants were checked and none were present on the flagged tables, so these are currently inaccessible through ordinary client table grants. Keep the no-grant posture until a reviewed RPC/policy is intentionally added.
- Build success does not prove an authenticated workflow works end-to-end.
- Live push sender is not connected.
- Payout history is record display only; no automatic bank transfer/withdrawal.
- Payment paths are implemented but not confirmed through real test transactions in this audit.
- Preview mode remains local/demo-only and must be clearly distinguished from production data.
- No real cross-account E2E testing was performed in this audit.
