# Integrations and production configuration

## Supabase

Project: **UNIVERY**, reference `xjdxzwwbltifrzxwvmhj`. The browser uses the project URL and public publishable key. Four migrations are applied remotely; all 16 public tables have RLS enabled. University of Port Harcourt / Choba is seeded.

Remote Auth provider settings, confirmation email delivery, recovery templates, rate limits, storage buckets, and allowed redirects were not exposed by the connected management tools. Verify them in **Supabase Dashboard → Authentication → Providers / URL Configuration / Email Templates / Rate Limits** before public signup. An end-to-end email or OAuth test has not been run; no test user was created.

## Maps and campus places

The website uses Leaflet with OpenStreetMap tiles, a Supabase `campus_locations` directory, and Geoapify walking routes. The public Explore map reads only active, verified directory entries inside the configured UNIPORT–Choba corridor; approved UNIVERY businesses are rendered separately. OpenStreetMap/Geoapify search results are private admin review candidates, not verified public locations. Provider object IDs prevent repeat imports; normalized-name matches warn reviewers, and possible duplicates require an explicit audited merge after source and coordinate review. No proximity-only automatic merge is performed.

Apply `supabase/migrations/20261203152500_campus_location_directory.sql` before enabling the directory. It adds public read access only to verified/active locations, permission-gated admin review RPCs, source/identity fields, audited merge actions and draft-by-default delivery zones. No reviewed location dataset or approved delivery polygon is seeded by this change; until verified entries exist, the public map correctly has no public landmark pins. Do not populate or activate records using unreviewed provider results.

Tapping walking directions requests browser location only after user action and sends coordinates to Geoapify for routing; Google Maps is an external fallback. Map visibility does not establish delivery eligibility. Delivery-zone polygons are admin-managed drafts until reviewed, and customer checkout/order enforcement against a polygon is not implemented because customer addresses currently have no coordinates.

Set `VITE_GEOAPIFY_API_KEY` in local/deployment environment configuration for walking routes and the admin-only candidate search. The browser key is visible by design; use a restricted browser key, never a private/service key, and monitor the provider's current quotas and terms. The verified directory and OpenStreetMap base tiles do not depend on Geoapify search results. OpenStreetMap attribution is shown on the map. Google Maps places data is not scraped or copied into the directory; only external directions links are provided.

## Cloudinary

Cloud name: `ubgfcxf0`. The Cloudinary Edge Function validates the signed-in user's account, role and merchant ownership, file bytes, image formats, and a 5 MiB limit before server-side upload. It is not deployed or configured with credentials.

The API secret pasted during setup is compromised and must be revoked/rotated in **Cloudinary Console → Product environment settings → API Keys**. Configure the replacement only as Supabase Edge Function secrets:

```text
CLOUDINARY_CLOUD_NAME=ubgfcxf0
CLOUDINARY_API_KEY=<new Cloudinary API key>
CLOUDINARY_API_SECRET=<newly rotated API secret>
```

Public image uploads do not cover identity documents. Government ID files remain unsupported until a private, access-controlled storage and review flow exists. Do not put the Cloudinary API secret in Vercel frontend variables or `.env.local`.

## Email delivery

The app uses Supabase Auth confirmation and recovery flows. Production delivery is not confirmed. Configure a production SMTP provider in the Supabase Dashboard's Auth SMTP settings, use a verified sender domain, and test signup, confirmation, resend, and recovery with a real inbox. Keep SMTP credentials in provider/Supabase secret settings, not Vite variables.

## Paystack

Paystack is intended to remain in TEST MODE. Payment initialization, server verification, webhook signature validation, idempotency, and database reconciliation must run in Supabase Edge Functions with test-only credentials. The frontend callback must never set an order to paid. Keep the Paystack secret key server-side and use a `sk_test_` key only. Do not configure live credentials. Checkout remains disabled until the backend and a real test transaction are verified.

## Operational checks before launch

- Verify Google OAuth client ID/secret in Supabase Auth and allowed app URLs.
- Configure verified SMTP and send real confirmation/recovery emails.
- Rotate the exposed Cloudinary secret, configure the new secret server-side, then deploy and test image uploads.
- Configure Paystack test credentials and verify success, failure, duplicate callback, webhook retry, and invalid-signature cases.
- Run RLS checks with separate customer and merchant accounts in staging.
- Review Supabase Security and Performance Advisor output after schema/function updates.
