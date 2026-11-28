# Integrations and production configuration

## Supabase

Project: **UNIVERY**, reference `xjdxzwwbltifrzxwvmhj`. The browser uses the project URL and public publishable key. Four migrations are applied remotely; all 16 public tables have RLS enabled. University of Port Harcourt / Choba is seeded.

Remote Auth provider settings, confirmation email delivery, recovery templates, rate limits, storage buckets, and allowed redirects were not exposed by the connected management tools. Verify them in **Supabase Dashboard → Authentication → Providers / URL Configuration / Email Templates / Rate Limits** before public signup. An end-to-end email or OAuth test has not been run; no test user was created.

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
