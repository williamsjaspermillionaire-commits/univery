# UNIVERY Website UI Restoration

## Current phase
PHASE 16 - Admin portal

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
- [x] PHASE 5 - Discovery and search
- [x] PHASE 6 - Merchant storefronts
- [x] PHASE 7 - Product details
- [x] PHASE 8 - Cart
- [x] PHASE 9 - Checkout
- [ ] PHASE 10 - Orders
- [ ] PHASE 11 - Tracking
- [ ] PHASE 12 - Customer account
- [ ] PHASE 13 - Merchant portal
- [ ] PHASE 14 - Rider portal
- [ ] PHASE 15 - Ambassador portal
- [x] PHASE 16 - Admin portal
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
- Phase 6: complete. Customer-facing live storefronts now use Supabase-approved/open business data, real cover and logo media, campus/address context, open status, local menu search, store categories, availability filtering, chat entry and Home/Explore navigation. Closed and unapproved businesses remain excluded by the existing catalog service and RLS. Store-to-merchant conversation creation now uses a scoped RPC that checks active customer approval and campus ownership; browser-side direct inserts are removed. A mocked regression test covers opening the store thread even if support-chat bootstrap fails. Live messaging remains blocked until its forward migration is safely applied and customer/merchant send-receive is verified.
- Phase 7: complete. Live catalog cards open a real product-detail view with approved Cloudinary media, name, description, category, price, store status/delivery fee, return-to-store navigation and the existing secure cart action.
- Phase 8: complete in existing live/preview implementation. Live carts are account-owned and grouped per store; quantity changes and zero-quantity removal use the customer commerce service. Loading, error, empty and unavailable-item states are rendered in the bag drawer.
- Phase 9: secure live checkout is connected. The flow creates the order from the selected store cart, validates the address/availability, obtains the Supabase session and initializes Paystack from the server endpoint. Live browser/payment verification remains credential-dependent.
- Phase 16: the private admin shell uses a dedicated responsive UNIVERY stylesheet, permission-filtered routes and grouped, collapsible desktop navigation. The overview now uses real Supabase counts and bounded order/application snapshots for date-range revenue/order charts, recent activity, pending approvals and support/risk alerts; it preserves honest empty states. Existing admin modules, search/status/date filters and authentication/authorization paths remain intact. A Riders module was added alongside Live Riders; customer records include order-volume context. Live mutation and credential E2E remain blocked where no admin account is available.
- Uiverse-inspired component layer: added one shared, token-driven interaction recipe for customer, partner and admin controls. It adapts the tactile press, layered surface and focus treatment ideas from selected MIT-licensed Uiverse Galaxy components; existing data, labels, handlers, form validation, permissions and role-specific styling remain in place. The layer adds visible keyboard focus, reduced-motion handling, compact control radii, subtle card edges, chips and loading treatment. It is a reusable system layer, not a claim that every authenticated route has received a full visual rebuild.
- Dark appearance follow-up: corrected the account settings rows that retained hardcoded white button backgrounds and low-contrast inherited text in dark mode. Rows now use the shared theme surface/text tokens, including system-dark mode; no theme state or account behavior changed.
- Phase 13: fixed the live merchant workspace's blank-content router mismatch. The app router now passes its active role and page into the workspace, which no longer expects a nonexistent `UNIVERY_CONTEXT.mode`. Merchant overview now shows account-owned store/review status, real order/catalog summaries and honest empty states; storefront-pending merchants retain dashboard access without stock or fulfillment controls. Internal app navigation now records role/page state for browser back/forward and continues restoring the last account-scoped page on refresh.
- Phases 10-15 and 17 remain on hold while this admin priority restoration is verified.

## Uiverse-inspired component layer
- [x] Explored Uiverse buttons, cards, inputs, forms, loaders and related patterns before implementation.
- [x] Adapted the pressed-button interaction, layered neutral card edge and accessible focus-ring ideas into existing UNIVERY styles and tokens.
- [x] Credited the inspected [krlozCJ button](https://github.com/uiverse-io/galaxy/blob/main/Buttons/krlozCJ_blue-dodo-17.html), [adamgiebl card](https://github.com/uiverse-io/galaxy/blob/main/Cards/adamgiebl_new-lionfish-4.html) and [adamgiebl input](https://github.com/uiverse-io/galaxy/blob/main/Inputs/adamgiebl_ordinary-impala-4.html); Galaxy is MIT licensed.
- [x] Added the shared component stylesheet after the website and admin styles; customer, partner, and admin action helpers now opt into the shared button recipe.
- [x] Replaced hardcoded light account-settings row surfaces with token-aware colors for explicit dark and system-dark themes.
- [x] Kept existing DOM semantics, action handlers, search, validation, Supabase reads/RPCs, auth, role checks and permissions unchanged.
- [x] Added focused tests for component registration, attribution, role-helper adoption, keyboard focus and reduced motion.
- [ ] Authenticated customer, merchant, rider, ambassador and admin page-by-page visual QA still requires appropriate test accounts.

## Verification results
- Current full website test suite: 153 passed, 0 failed.
- Production Vite build: passed.
- `git diff --check`: passed.
- Browser QA of the available unauthenticated sign-in page: checked 1920, 1600, 1440, 1366, 1280, 1024, 768 and 390px widths; no horizontal overflow. Desktop/mobile screenshots were inspected; account-access tabs switched correctly, keyboard focus remained visible, and the browser reported no console or page errors. No sign-in was submitted. A clearly labeled local CSS-only profile fixture confirmed dark account-setting rows render with dark surfaces and readable foregrounds; no account data was used. This does not substitute for authenticated workspace QA.
- Browser QA: 320px, 390px, 1365×768 and 1280×600 auth layouts inspected; no horizontal overflow. Short-window registration scrolls inside its desktop panel.
- Both auth photos loaded locally and visually verified; the supplied 1920×1440 JPEG is about 0.5 MB.
- Live customer Home, Explore, category filtering, search-result routing and no-match states exercised against test catalog fixtures; no production catalog credentials were used.
- Browser visual QA used a clearly labeled temporary fixture at 1440×900, 1024×768 and 390×844; layouts had no horizontal overflow and Home omitted the Explore map. The fixture and its local storage were removed afterward.
- Browser navbar QA verified the centered desktop capsule and separate brand capsule, all role CTAs, the tablet More menu and its active Store state; Explore search and store navigation also passed at 900px and 390px. The explicit local preview was exited and its demo storage key removed; the browser returned to the sign-in screen.
- Normal customer application no longer exposes an admin login link in auth or footer.
- Admin desktop layout correction and responsive overview implementation are documented in `docs/UNIVERY-ADMIN-RESTORATION.md`; live-data dashboard screenshot QA remains credential-dependent.
- Merchant incident regression tests verify the router passes active role/page, browser `popstate` restores the prior workspace page, the approved-merchant/missing-business state fails explicitly rather than offering duplicate onboarding, and storefront-review messaging does not claim stock/fulfillment access.
- Merchant dashboard backend review checked the owner-scoped business, order, product and inventory reads; payout history RPC; merchant-application approval workflow; and RLS policies for merchant business, order/order-item, product and inventory access. This was source/migration review only, not a live authenticated Supabase query.
- Local browser QA of the available unauthenticated sign-in page at 1440×900, 768×1024 and 390×844 found no horizontal overflow, browser console errors or failed network requests. This does not substitute for merchant workspace screenshot or live-data QA.

## Files changed
- `docs/UNIVERY-WEB-UI-RESTORATION.md`: added persistent restoration checklist.
- `design-system.css`: added shared website tokens and responsive auth rules; replaced the customer sidebar/full-width header materials with the dual-capsule desktop navbar and compact responsive layout.
- `styles.css`: updated the customer shell grid and removed obsolete full-width header/theme treatments.
- `tests/desktop-navigation.test.js`: added regression checks for role-aware destinations, retained utility actions, active state and responsive structure.
- `src/auth.js`: paired the supplied Lagos photo with the local UNIPORT library inset, with source credits and concise brand copy; refined Google sign-in markup while preserving OAuth.
- `app.js`: separated live Home from Explore and routed live search/category interactions to filtered approved listings.
- `tests/customer-home-discovery.test.js`: added regression coverage for live home limits, category/search behavior, empty matches and returning home.
- `app.js`: added live storefront menu search/category filters, store navigation, product-detail routes and preview product-detail handling.
- `design-system.css`: added responsive storefront toolbar, breadcrumbs, availability states and product-detail surfaces.
- `tests/customer-home-discovery.test.js`: expanded coverage for storefront branding/status/search/filter states and live product-detail navigation.
- `src/admin-access.js`: added Rider operations, customer order context, table date/status/search controls, a live-data admin overview, grouped navigation and a sidebar collapse control.
- `src/admin.css`: dedicated responsive admin shell with a corrected fixed sidebar, bounded content width, auto-fit KPI grids, compact panels, controls and tablet drawer behavior.
- `tests/admin-navigation.test.js`: expanded admin shell and operation regression coverage.
- `public/francis-odeyemi-campus.jpg`: added the optimized photo supplied for the auth screen.
- `public/uniport-campus-library.jpg`: added CC0 UNIPORT library exterior photograph.
- `src/partner-workspaces.js`: consume the router's active role/page, distinguish merchant approval from storefront review, restore merchant-specific overview data and guard storefront-pending actions.
- `app.js`: pass the current mode and page into the live partner workspace renderer and preserve internal navigation in browser history.
- `design-system.css`: hide duplicate partner navigation beneath the shared role-aware header and style the storefront/status/operations overview surfaces responsively.
- `tests/merchant-dashboard-rendering.test.js`: cover live router-to-workspace propagation and the relevant approval/RLS contract.
- `src/ui-components.css`: added scoped, Uiverse-inspired UNIVERY button, surface, form-control, chip, status and loading recipes using existing theme tokens, focus states and reduced-motion behavior; includes creator/source and MIT license attribution.
- `index.html`: loads the shared UI component layer after the existing website and admin styles.
- `app.js`, `src/partner-workspaces.js`, `src/admin-access.js`: apply the shared action-button recipe through existing render helpers without changing actions or data handling.
- `tests/univery-ui-components.test.js`: verifies stylesheet order, source attribution, helper integration, keyboard focus and reduced-motion handling.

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
- Latest test suite: 155 passed, 0 failed.
- Latest production build: passed.
- Store messaging regression test: verified RPC-based thread creation/loading/opening with a mocked Supabase client when support-chat setup fails. The new production RPC has not been applied.

## Known blockers
- Authenticated browser QA against production campus data requires an account with an approved campus profile.
- Authenticated merchant identity, application/business ownership, live dashboard queries, direct-refresh behavior under an active session, browser navigation screenshots and merchant console/network inspection require an approved merchant account/session. The shared browser currently exposes only the sign-in screen; no merchant data was inspected or fabricated.
- Live Google OAuth callback and password-reset E2E still require provider credentials.
- The production frontend bundle now includes the admin rider-column and staff-session fixes; authenticated live-page QA still requires an approved admin session.
- Supabase production migration history has substantial local/remote drift. The admin payment RPC fix and the secure merchant-chat RPC are staged as forward migrations but must not be applied until that history is reconciled. The latest browser report confirms `public.start_merchant_chat(p_business_id)` is absent from PostgREST's schema cache; apply the focused chat migration and reload the schema cache before expecting live store messaging to work.

## Next exact task
With an approved merchant session, verify the live user's merchant role, approved application, owned business and storefront review status; inspect dashboard requests/console and test Overview, Orders, Messages, Products, Store and Manage store at desktop/tablet/mobile widths, including refresh and browser history. Then continue the remaining admin portal restoration with approved admin credentials.
