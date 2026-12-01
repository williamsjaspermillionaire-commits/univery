# UNIVERY Website UI Restoration

## Current phase
PHASE 5 - Discovery and search

## Non-negotiable scope
- Website only.
- Preserve UNIVERY colors: lime `#C8FF45`, near-black `#151515`, ivory `#F7F7F2`.
- Preserve real authentication, Supabase, Paystack, role, RLS and live commerce behavior.
- Do not touch the Expo/mobile application.
- Preview/demo data is clearly marked and must not be presented as production data.

## Phase checklist

### PHASE 0 - Baseline audit
- [x] Repository structure
- [x] Website entry point
- [x] Route inventory
- [x] Navigation implementation
- [x] Global styles
- [x] Design-system files
- [x] Authentication logic
- [x] Supabase integration
- [x] Role and permission checks
- [x] Existing tests
- [x] Broken layouts
- [x] Duplicate/conflicting CSS
- [x] Reusable and obsolete components
- [x] Working functionality baseline
- [x] Persistent checklist
- [x] Baseline build

### Remaining phases
- [x] PHASE 1 - Design foundation
- [x] PHASE 2 - Global website shell
- [x] PHASE 3 - Authentication
- [x] PHASE 4 - Customer homepage
- [ ] PHASE 5 - Discovery and search
- [ ] PHASE 6 - Merchant storefronts
- [ ] PHASE 7 - Product details
- [ ] PHASE 8 - Cart
- [ ] PHASE 9 - Checkout
- [ ] PHASE 10 - Orders
- [ ] PHASE 11 - Tracking
- [ ] PHASE 12 - Customer account
- [ ] PHASE 13 - Merchant portal
- [ ] PHASE 14 - Rider portal
- [ ] PHASE 15 - Ambassador portal
- [ ] PHASE 16 - Admin portal
- [ ] PHASE 17 - Other routes

## Initial route inventory

| Route | Page | Auth | Role | Existing implementation | Status |
|---|---|---:|---|---|---|
| `/` | Client auth or customer application | Conditional | Customer/public | `src/main.js`, `src/auth.js`, `app.js` | Auth and live customer home complete; discovery in progress |
| `/admin/login` | Private admin sign-in | Public route, approved role required after login | Admin | `src/main.js`, `src/admin-access.js` | Existing protected entry; broader workflow review remains |
| `/admin/dashboard` | Admin overview | Yes | Approved admin | `src/admin-access.js` | Existing protected route; broader workflow review remains |
| `/admin/*` | Admin workflow pages | Yes | Admin, permission-aware | `src/admin-access.js` | Existing permission-aware routes; workflow verification remains |

Additional routes are internal SPA screens, not URL routes: customer home/explore/orders/messages/profile; merchant overview/orders/messages/products/store; rider deliveries/messages/earnings/profile; ambassador dashboard/campaigns/referrals/messages/earnings.

## Baseline defects
- Two overlapping legacy navigation systems/styles exist: `styles.css` and `design-system.css`.
- Auth, customer app and partner/admin surfaces use competing spacing and material overrides.
- Some merchant, rider, ambassador and admin workflows still show incomplete or disconnected states.
- Full route and backend inventory remains incomplete.

## Phase 1/2/3 progress
- [x] Shared website tokens and liquid-glass materials established.
- [x] Authenticated desktop header rebuilt as separate floating brand and centered navigation capsules, with a lime role-aware CTA.
- [x] Role-specific desktop destinations use the existing page registry; tablet navigation collapses into an accessible More menu with an active-page indicator.
- [x] Search, campus selection, notifications, customer cart, support, approved role switching, admin-console access and sign-out remain connected through the header controls/account menu.
- [x] Customer sidebar removed from the app shell; role-specific floating mobile bottom navigation remains available on small screens.
- [x] Logged-out auth split-screen completed.
- [x] Registration uses the same auth layout and remains backend-wired.
- [x] Auth visual pairs the supplied Lagos photo with the UNIPORT library image and credits each source.
- [x] Desktop auth stays within the viewport; longer forms scroll inside the form panel.
- [x] Google sign-in retains Supabase OAuth and uses a recognizable provider-style control.
- [x] PHASE 4 live customer home shows only the selected campus's approved catalog.
- [x] Home categories and preview listings navigate to a distinct Explore view.
- [x] Explore search and category filters constrain both product and matching-store results.
- [x] Search/filter empty states distinguish no matches from a campus with no approved stores.
- [x] Mobile auth tested at 390px with no horizontal overflow.
- [x] Mobile auth tested at 320px with no horizontal overflow.
- [x] Desktop auth tested at 1440px with balanced panel widths.
- [x] Normal customer app/admin footer link removed.
- [x] Authenticated header and app shell visually tested at 1710, 1440, 1280, 1200, 1160, 1024, 900, 760, 390 and 320px; no viewport overflow.
- [x] Role CTAs, tablet More menu/current-page state, mobile navigation, Explore search and a customer store/menu route smoke-tested in the explicitly labeled local preview.
- [ ] Authenticated live login, OAuth callback and password reset require credentials and provider test coverage.

## Phase status and route quality
- Phase 0: complete.
- Phase 1: complete.
- Phase 2: authenticated shell complete with separate desktop capsules, centered role-aware navigation and the existing floating mobile navigation. The logged-out surface remains the current sign-in/create-account experience because the route inventory contains no public marketplace pages.
- Phase 3: UI complete and backend logic preserved; live authentication E2E remains credential-dependent.
- Phase 4: live customer Home is complete; it uses only the approved catalog, caps the home preview at three stores and four products, and leaves discovery controls on Explore.
- Phase 5: local responsive search and filtering checks pass at tablet and phone widths. Search opens Explore; category filters constrain matching businesses and products, repeated live categories are deduplicated, and no-match states are distinct from an empty campus. Authenticated production-catalog QA remains blocked on a suitable account.
- Phase 6: customer-facing store/menu navigation was smoke-tested in the labeled local preview at phone width; live approved-store verification remains.
- Phases 7-17: product details and later role/payment/tracking workflows still need restoration and verification.

## Verification results
- Full website test suite: 136 passed, 0 failed.
- Production Vite build: passed.
- `git diff --check`: passed.
- Browser QA: 320px, 390px, 1365×768 and 1280×600 auth layouts inspected; no horizontal overflow. Short-window registration scrolls inside its desktop panel.
- Both auth photos loaded locally and visually verified; the supplied 1920×1440 JPEG is about 0.5 MB.
- Live customer Home, Explore, category filtering, search-result routing and no-match states exercised against test catalog fixtures; no production catalog credentials were used.
- Browser visual QA used a clearly labeled temporary fixture at 1440×900, 1024×768 and 390×844; layouts had no horizontal overflow and Home omitted the Explore map. The fixture and its local storage were removed afterward.
- Browser navbar QA verified the centered desktop capsule and separate brand capsule, all role CTAs, the tablet More menu and its active Store state; Explore search and store navigation also passed at 900px and 390px. The explicit local preview was exited and its demo storage key removed; the browser returned to the sign-in screen.
- Normal customer application no longer exposes an admin login link in auth or footer.

## Files changed
- `docs/UNIVERY-WEB-UI-RESTORATION.md`: added persistent restoration checklist.
- `design-system.css`: added shared website tokens and responsive auth rules; replaced the customer sidebar/full-width header materials with the dual-capsule desktop navbar and compact responsive layout.
- `styles.css`: updated the customer shell grid and removed obsolete full-width header/theme treatments.
- `tests/desktop-navigation.test.js`: added regression checks for role-aware destinations, retained utility actions, active state and responsive structure.
- `src/auth.js`: paired the supplied Lagos photo with the local UNIPORT library inset, with source credits and concise brand copy; refined Google sign-in markup while preserving OAuth.
- `app.js`: separated live Home from Explore and routed live search/category interactions to filtered approved listings.
- `tests/customer-home-discovery.test.js`: added regression coverage for live home limits, category/search behavior, empty matches and returning home.
- `public/francis-odeyemi-campus.jpg`: added the optimized photo supplied for the auth screen.
- `public/uniport-campus-library.jpg`: added CC0 UNIPORT library exterior photograph.

## Components to restore
- Shared website shell
- [x] Desktop/floating navigation
- [x] Mobile navigation/menu
- Authentication split panel
- Campus image asset
- Shared buttons, inputs, cards, dialogs, toasts, badges and skeleton states

## Backend integrity
- Supabase services remain untouched during this phase.
- No migrations or provider credentials will be changed.
- No payment workflow changes until separately verified.

## Tests and build
- Baseline test suite: 128 passed, 0 failed.
- Baseline production build: passed.

## Known blockers
- Authenticated browser QA against production campus data requires an account with an approved campus profile.
- Live Google OAuth callback and password-reset E2E still require provider credentials.

## Next exact task
Continue Phase 6 by verifying customer-facing merchant storefronts against an approved live catalog, then restore product-detail interactions in Phase 7. Local preview flows are smoke-tested; production catalog verification still requires an authenticated approved-campus account.
