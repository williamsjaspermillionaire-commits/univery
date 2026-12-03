# UNIVERY Admin Portal Restoration

## Scope

- Priority restoration of `/admin/*`
- Existing Supabase authentication, roles, RLS and RPC mutations preserved
- No Expo/mobile changes
- No production data created or modified during local verification

## Completed

- Restored the shared admin date formatter used by applications and other operational tables; null/invalid timestamps render as an em dash rather than throwing.
- Added the missing kobo-to-naira formatter used by existing admin financial modules.
- Dedicated responsive admin shell and scoped UNIVERY brand styling
- Private owner/staff navigation grouped by workflow, with server-role and permission filtering
- Fixed desktop sidebar with one scrolling navigation region, pinned identity, and a collapse/expand control; tablet and mobile use the accessible drawer
- Added a monochrome loading indicator before session/permission checks, a black/white light sweep on page switches, and subtle content entrance animation; respects reduced-motion preferences
- Fixed the admin payment RPC limit expression (`LEAST`/`GREATEST`) in a forward migration while preserving the existing finance authorization check
- Aligned rider-directory fields with the actual `rider_profiles` schema and corrected Staff access self-checks to use the signed-in session user
- Search, status and date controls for admin tables
- Dashboard overview with live database counts, date-range paid-revenue/order charts, recent order activity, pending approvals, support/risk alerts and permission-aware quick actions
- Auto-fit KPI and dashboard panel grids with bounded content widths and responsive tablet/mobile behavior
- Order operations and rider assignment
- Live consent-based rider location map
- Rider profile and delivery activity module
- Application, merchant, customer and product moderation modules
- Customer order-volume context
- Refund review through protected RPC
- Payout ledger and protected payout workflow
- Influencer/referral workflows
- Paystack transaction read-only reconciliation
- Support tickets and customer support chat
- Fraud/risk queue
- Campus and university management
- Staff permission and owner revocation workflows
- Referral and audit records
- Real analytics metrics and 14-day order-volume chart

## Desktop dashboard correction checklist

- [x] Keep KPI counts and order/application data sourced from Supabase; do not inflate empty database figures.
- [x] Use the latest 1,000 order/application records only where the overview needs bounded detail, and label that limit in the UI.
- [x] Group permission-filtered navigation and allow the desktop sidebar to collapse without affecting routes.
- [x] Keep chart range changes local to the loaded live order snapshot; the page Refresh control reloads the database snapshot.
- [x] Keep application/review mutations on their existing authorized RPC paths.
- [x] Inspect the responsive dashboard shell at 1920, 1600, 1440, 1366, 1280, 1024, 768 and 390px using a clearly labeled, zero-data layout fixture; `document` and `body` widths stayed within each viewport, the desktop sidebar collapsed on tablet, and KPI columns adapted to available width.
- [x] Capture and inspect fixture screenshots at desktop, tablet and mobile sizes; the fixture contains no purported live values.
- [ ] Inspect the authenticated dashboard and capture screenshots with real database values at those widths. The available local browser session is signed out, so this still requires an authorized admin session.

## Backend verification

- Admin login requires an approved `admin` role.
- Owner and staff navigation is permission-aware.
- Mutations use existing Supabase RPCs or RLS-controlled table operations.
- No service-role secret or frontend privilege bypass was introduced.
- Existing migrations remain the authorization source of truth.

## Notifications

- The user notification table is intentionally not exposed as an admin-wide inbox.
- Its RLS currently limits rows to the signed-in notification owner.
- No fake admin notification data was introduced.
- A dedicated notification admin surface should require a separate, permission-checked RPC.

## Testing

- Focused admin navigation tests: 14 passed, 0 failed.
- Full test suite: 148 passed, 0 failed.
- Production build: passed.
- `node --check src/admin-access.js`: passed.
- `git diff --check`: passed.
- Admin `/admin/login` browser smoke: 1440px and 390px; no horizontal overflow.
- CSS layout fixture matrix: 1920, 1600, 1440, 1366, 1280, 1024, 768 and 390px; no document/body horizontal overflow. KPI columns adapted to 5/4/4/3/3/2/3/2 at those widths, and the navigation drawer replaced the sidebar at tablet/mobile widths.
- Desktop, tablet and mobile fixture screenshots were inspected; the fixture was labeled as non-live and used em-dash/empty states, not fabricated metrics.
- Interactive page-transition visual QA remains unverified: the shared browser tab shows a temporary fixture with non-link navigation, not the live admin application.

## Live blockers

- Production migration history has substantial local/remote drift: multiple migrations exist only remotely and others only locally. The payment RPC correction is a forward migration but has not been applied; do not run `db push` until migration history is reconciled.
- The production frontend bundle (`index-KlR8lZVC.js`) contains the rider-column and staff-session fixes. Authenticated live-page QA still requires an approved admin session.
- Live dashboard/mutation verification requires an approved admin account.
- Password and Supabase session credentials were not available.
- Live Paystack reconciliation requires production or approved test transactions.
- Live rider location and chat data require real authorized sessions/records.

## Remaining admin work

- Browser-test mutations with an approved admin account.
- Test direct-route permission denial for every permission class.
- Verify customer order-detail drill-down.
- Verify add/edit/detail dialogs against live records.
- Verify notification records with a secure admin read RPC if introduced.
