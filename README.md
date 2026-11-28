# UNIVERY campus MVP

A mobile-first, browser-runnable MVP built from the product brief. The workspace was empty when implementation began, so this first release focuses on the core campus order loop and role-aware workflows.

## Run it

Use Node.js 20.19+ or 22.12+ and run `npm install`, then `npm run dev`. Vite prints the local URL. Run the automated domain and workflow checks with `npm test`; create a production bundle with `npm run build`.

The project uses the Supabase JavaScript client from Vite. Local development reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from `.env.local`; copy `.env.example` as a template. The publishable key is intended for browser use and must be paired with restrictive Row Level Security. Never put a service-role key or secret key in a `VITE_` variable. Configure the app URL and email redirect URLs in Supabase Auth before inviting users.

The Phase A schema is in `supabase/migrations/20261128120000_phase_a_identity_and_campus.sql`. The repository is linked to Supabase production project `UNIVERY` (`xjdxzwwbltifrzxwvmhj`). The migration has been reviewed and dry-run against that project but remains pending explicit confirmation before applying. A first administrator must be provisioned by an authorized operator through a trusted Supabase SQL session; there is no public admin registration.

## Local preview workflow

1. In Customer mode, add a menu item and place a demo order from the cart.
2. Use the role switcher to enter Merchant mode. Accept the order, start preparing it, and mark it ready. The pickup code appears on the merchant order.
3. Switch to Rider mode, accept the delivery, and enter the pickup code shown in Merchant mode.
4. Switch back to Customer mode and open Orders. The delivery code is on the order tracking page.
5. Return to Rider mode and enter the customer delivery code.
6. Operations mode shows order records and campus service switches.

When Supabase credentials are absent, choose **Explore the local preview**. The preview is persisted in this browser's local storage, so refreshes keep demo state. Use the browser console and run `localStorage.removeItem("univery.mvp.v1")` to reset it. Authenticated identities use a separate account-scoped local key.

## Included in this MVP

- Responsive customer home, campus discovery, merchant menus, single-merchant cart and checkout, order history, tracking timeline, saved campus delivery point, notifications, and support request capture.
- Merchant order queue with guarded status progression, basic storefront and product views, and an order pickup code.
- Rider delivery queue, one-active-delivery check, pickup code verification, and customer delivery code verification.
- Shared demo domain rules and automated unit tests for pricing, legal status transitions, rider assignment, code expiry, and single-use pickup and delivery verification.
- Operations overview with counts derived from actual local order records and campus service-category controls.
- Ambassador referral overview with an explicitly unconfigured referral ledger.
- UNIVERY brand colors from the brief: lime #C8FF45, black #151515, ivory #F7F7F2, muted grey #777777, and white.

## Phase A boundary and remaining work

The app now has a Supabase client, email/password sign-in, email-verification messaging, password recovery, persisted sessions, profile/campus loading, customer role creation, pending partner applications, and a role switcher limited to database-approved roles. The migration enables RLS for identity and campus tables; role approvals go through a protected, audited database function. When the project keys are absent, sign-in is disabled and the app offers a clearly labeled local preview.

The product is not yet ready for production commerce. Catalog, cart, checkout, payments, order history, dispatch, delivery verification, tracking, addresses, support tickets, merchant/rider dashboards, and admin operational metrics still use sample content or browser-local behavior. Do not use those workflows for real orders, money, dispatch, identity checks, or delivery proof. Direct campus changes are rejected by the Phase A database policy until a reviewed campus-change workflow is implemented; multi-university isolation for operational data will be added with the relevant later-phase tables and policies.

## Deployment and next phases

Vercel is configured to build the Vite app into `dist`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the Vercel project environment before deploying. The production database was confirmed to have zero Auth users and no app tables before activation. No migration has been applied yet.

The GitHub origin is `williamsjaspermillionaire-commits/univery`. Phase A changes add the Supabase CLI configuration and reviewed migration. Before activating the database migration, confirm the CLI's production mutation prompt, then provision the first operator and test RLS with separate ordinary accounts. After Phase A is active and security-tested, move merchants, products, inventory and checkout into database-backed services; then implement the server-validated order lifecycle and rider verification before realtime, storage, operations, payments, and production security testing.
