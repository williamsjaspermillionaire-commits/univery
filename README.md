# UNIVERY

UNIVERY is a mobile-first campus marketplace for customers, merchants, riders, campus influencers/ambassadors and operations. The production app is hosted at https://univery.vercel.app and uses Vite, Supabase Auth/Postgres/Realtime, and server-side Paystack integration endpoints.

## Development

- Node.js 20+ (use a current supported LTS)
- `npm ci`
- `npm run dev`
- `npm test`
- `npm run build`

## Native mobile app

The Expo/React Native Android and iOS workspace is in [mobile/](./mobile/). It currently provides shared-account sign-in and recovery, a protected customer shell, campus catalog reads, order history and profile sign-out. It is an initial mobile slice, not a complete feature-parity release; see [mobile/README.md](./mobile/README.md) for implemented scope, local setup, and external build requirements.

Browser configuration is provided through Vite environment variables. Public client keys (Supabase publishable key and Geoapify browser key) may be used in the client; never expose Supabase service-role keys, Paystack secret keys, Firebase service-account credentials, or other server secrets through `VITE_*`.

## Connected components

- Supabase authentication, identity/profile onboarding, role applications and approved-role switching.
- Customer catalog, addresses, per-business cart, order creation and Paystack checkout/verification/webhook endpoints.
- Merchant and rider workspaces, store settings, product/inventory controls, order progression, delivery handoff and payout-history RPC.
- In-app notifications, realtime updates, chat infrastructure, referral/ambassador services and location/map services.
- Separate admin portal with guarded operations access and permission checks.
- Production database migrations are stored in `supabase/migrations`; app source and API endpoints are tracked in this repository.

## Important operational boundaries

The app has a local-preview mode for exploring UI flows. Preview records are local demo data and are **not** real orders, payments, dispatch, delivery, earnings, or partner actions. Do not confuse preview screens or placeholder statistics with production records.

Some production integrations are implemented but not fully end-to-end verified. Specifically:
- Paystack payment paths require test-mode verification with real authenticated test accounts and webhook configuration before launch. Do not enable live keys until an explicit go-live review.
- Push devices can be registered, but push delivery is not active until a server-side sender and credentials are configured.
- Payout history displays admin-created payout records. This is not automatic bank settlement, and earnings shown as gross sales/fees are not a withdrawable balance.
- Merchant/rider/customer delivery transitions have secure backend operations; real cross-account testing remains required.
- External email delivery, OAuth provider configuration, document uploads, refunds, location tracking, and other integrations must be checked against the current configuration before they are advertised as fully operational.

## Security

- RLS is enabled on public application tables. Access must be reviewed against both policies and table/function grants.
- Authorization decisions must be made server-side or in guarded database functions, not from client role state.
- Do not create a public admin registration flow. Provision the owner/admin account through a verified, authorized procedure.
- Do not place secrets in source control, client environment variables, logs, or screenshots.
- Treat all real user data, location, chats, addresses, financial records and documents as private.

## Current verification

Automated tests and production builds are useful checks, but they are not a substitute for account-to-account QA. The ongoing completion checklist is tracked in [docs/production-connection-audit.md](docs/production-connection-audit.md). Items are marked complete only after the implementation and its verification are recorded.
