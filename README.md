# UNIVERY campus commerce platform

A mobile-first campus marketplace for customers, merchants, riders, and campus partners. The authenticated app uses Supabase for identity, onboarding, approved roles, and read-only campus catalog browsing. The local preview remains available for exploring the original demo workflows.

## Run it

Use Node.js 20.19+ or 22.12+ and run `npm install`, then `npm run dev`. Vite prints the local URL. Run the automated domain and workflow checks with `npm test`; create a production bundle with `npm run build`.

The project uses the Supabase JavaScript client from Vite. Local development reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from `.env.local`; copy `.env.example` as a template. The publishable key is intended for browser use and must be paired with restrictive Row Level Security. Never put a service-role key or secret key in a `VITE_` variable. Configure the app URL and email redirect URLs in Supabase Auth before inviting users.

The repository is linked to Supabase production project `UNIVERY` (`xjdxzwwbltifrzxwvmhj`). Four reviewed migrations have been applied through the local Supabase CLI and verified in remote history: Phase A identity/campus, onboarding/OAuth, merchant catalog/carts/orders, and account security controls. The public schema now has 16 tables, all with RLS enabled. No Auth users have been created. There is no public admin registration; the first administrator must be provisioned by an authorized operator.

## Local preview workflow

1. In Customer mode, add a menu item and place a demo order from the cart.
2. Use the role switcher to enter Merchant mode. Accept the order, start preparing it, and mark it ready. The pickup code appears on the merchant order.
3. Switch to Rider mode, accept the delivery, and enter the pickup code shown in Merchant mode.
4. Switch back to Customer mode and open Orders. The delivery code is on the order tracking page.
5. Return to Rider mode and enter the customer delivery code.
6. Operations mode shows order records and campus service switches.

When Supabase credentials are absent, choose **Explore the local preview**. The preview is persisted in this browser's local storage, so refreshes keep demo state. Use the browser console and run `localStorage.removeItem("univery.mvp.v1")` to reset it. Authenticated identities use a separate account-scoped key; authenticated screens do not show the preview catalog, orders, or role records.

## Supabase-backed features

- Email/password login and registration, email verification handling, Google OAuth entry, password recovery/reset, remembered sessions, and same-origin return paths.
- Nigerian phone validation, policy acceptance through an authenticated database function, and three-step customer onboarding with university/campus selection.
- Approved-role loading and switching; administrator access is isolated from ordinary role switching. Partner role requests are reviewed through a guarded, audited RPC.
- Read-only campus catalog service and customer browse UI backed by approved, open stores and available products. The authenticated UI fails closed and never falls back to preview fixtures.
- Authenticated customer address management and persistent per-business carts, protected by database ownership checks. Checkout remains disabled until server-verified payments are available.
- Cloudinary upload validation and server-side signing foundation in a Supabase Edge Function. It is not deployed, and the exposed Cloudinary API secret must be rotated before configuration. Identity document uploads remain disabled.
- Database schema for merchant stores, products/categories/inventory, customer addresses, carts, orders, order items/events, and guarded checkout/order transition RPCs. Order creation remains unpaid and is not exposed as live checkout until a payment backend is connected.
- Server-side checks for email confirmation, completed onboarding, and suspended accounts; signup metadata cannot choose a campus or record consent.

## Local preview features

- Responsive customer home, merchant menus, cart and demo checkout, order history, tracking timeline, delivery codes, merchant/rider demo flows, notifications, support capture, operations screens, and ambassador referral overview.
- These records and state transitions are browser-local demonstrations. They are not real orders, payments, dispatch, delivery verification, or partner operations.
- UNIVERY brand colors from the brief: lime #C8FF45, black #151515, ivory #F7F7F2, muted grey #777777, and white.

## Current boundaries and remaining work

Authentication, account onboarding, the role application foundation, and read-only catalog browsing are connected to Supabase. The migration history is verified on the remote project. Automated tests cover client validation, role switching, service behavior, and static RLS/permission rules; they do not replace live cross-account tests with separate accounts.

There is no real registration, email delivery, Google OAuth, or login test yet because no real user was available and no fake user was created. Google provider setup and Supabase email-confirmation settings must be verified in the dashboard. Paystack test payments, customer order history, dispatch, delivery tracking/OTP, notifications, support tickets, detailed merchant/rider/influencer workspaces, and admin operations are not yet connected to the UI. The order RPC creates an unpaid order only; no payment is marked successful. Phone numbers are validated and stored but are not OTP-verified.

## Deployment and next phases

Vercel build settings are present in `vercel.json` (Vite, `npm ci`, `npm run build`, `dist`, and SPA fallback). No Vercel project has been verified or deployed from this checkout yet. The remote database currently has no Auth users, profiles, merchant businesses, or orders.

The GitHub origin is `williamsjaspermillionaire-commits/univery`. See [architecture](docs/architecture.md), [deployment](docs/deployment.md), and [integration setup](docs/integrations.md) for configuration and current boundaries. Next steps are production provider setup, deployment authorization, staging RLS tests, and Paystack test-mode verification before enabling checkout.
