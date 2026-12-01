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

## Native mobile progress — 2026-12-01

### Completed
- Added an Expo/TypeScript app using the existing Supabase project and secure persisted auth sessions.
- Implemented email sign-up/sign-in, email verification and password-recovery links, shared account access, campus onboarding, customer catalog search, customer order history, and account sign-out.
- Added UNIVERY app branding, Android/iOS identifiers, EAS build profiles, and safe-area-aware screens.
- Added mobile typecheck, unit-test, SDK-version, and iOS/Android JavaScript bundle validation to CI.

### Fixed and integrated
- Aligned `react-dom` with the Expo app's React version to keep lockfile installation deterministic.
- Surfaced session restoration errors on sign-in and guarded password-reset access behind an authenticated recovery session.
- Reused the existing onboarding RPC, policy copy, phone normalization and shared Supabase source of truth. No production migration was applied.

### Verified
- Mobile TypeScript check passed.
- Mobile utility tests passed.
- Expo JavaScript exports passed for iOS and Android. These validate the JS bundles, not installable native binaries.
- `expo install --check` passed before the explicit `react-dom` pin; rerun it after the lockfile installation completes.

### Remaining features
- Mobile role parity is incomplete: merchant, rider, ambassador and admin experiences, checkout/payment, order placement/details, tracking/maps, chat, push delivery, uploads/camera, and full lifecycle E2E are not implemented or verified.
- No APK, AAB, IPA or native development build has been produced.
- Web, backend, payment, dispatch, refund, RLS cross-account, realtime and mobile end-to-end journeys still need authenticated test coverage.

### Security and dependency status
- Mobile dependency audit reports three moderate advisories in the Expo fingerprint/minimatch dependency chain. The suggested automatic fix would downgrade Expo to a major-incompatible SDK; no forced downgrade or override was applied. Recheck after a compatible Expo patch is available.
- Expo Doctor could not finish its Expo API schema check because the current environment could not establish the external TLS connection. CI uses the local Expo SDK dependency check and platform bundle exports instead.
- A complete cross-platform security audit is still outstanding. Production Supabase migration drift remains a separate blocker; do not apply migrations until reconciled.

### Android, iOS and release blockers
- Android/iOS JavaScript bundles compile. Android native builds still need an Android SDK/device or authenticated EAS build; the local environment has no detected Android SDK/ADB.
- Local iOS builds require macOS/Xcode. EAS cloud builds require an authenticated Expo account, app signing setup, and authorization to use the service.
- Production releases remain blocked on provider credentials, verified sandbox and cross-account E2E testing, migration reconciliation, final legal review, and store privacy/permission disclosures.

## Marketplace visual refinement — 2026-12-01

### Implemented
- Reused approved catalog product images and merchant cover/logo paths in the authenticated web marketplace and storefront, validating every rendered remote image against the shared HTTPS Cloudinary URL guard.
- Added image-load fallbacks, a real catalog-product feature image when available, and horizontally browsable mobile web categories.
- Updated the native customer marketplace to show catalog product imagery, merchant/category names, active catalog category filters, a personalized profile greeting, campus location, and loading skeleton cards.
- Corrected the narrow-phone live merchant card layout so its text and delivery details remain inside the card.

### Verified
- Web tests: 127 passed; Vite production build passed.
- Native TypeScript check passed; 4 native utility tests passed; Expo SDK dependency compatibility check passed.
- iOS and Android JavaScript bundle exports passed. No native APK/AAB/IPA was produced.
- Browser QA covered desktop and 390px mobile widths using a temporary local visual fixture; the mobile page had no horizontal overflow and product/store image layouts rendered. This was not authenticated live-catalog or backend E2E testing.

### Remaining
- This is a focused marketplace refinement, not a complete platform-wide redesign. Customer checkout/tracking, role dashboards, shared forms/dialogs, accessibility/performance audits, authenticated live-data QA, and full native role parity remain outstanding.
