# Deployment

## Build and test locally

```sh
npm ci
npm test
npm run build
npm run preview
```

`npm run preview` serves the production build locally. The Vercel settings in `vercel.json` use Vite, `npm ci`, `npm run build`, `dist`, and an SPA fallback to `/index.html`.

## Vercel environment

Add these browser-safe variables to Development, Preview, and Production as appropriate:

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<Supabase publishable key>
```

The client also accepts `VITE_SUPABASE_ANON_KEY` as a compatibility alias. Use the project's public publishable/anon key only. Never put a Supabase service-role key, Cloudinary API secret, or Paystack secret in a `VITE_` variable.

## Private merchant identity verification

The merchant application stores government ID files in the private `merchant-verification-documents` Supabase Storage bucket. Configure these server-only Vercel variables; do not prefix them with `VITE_`:

```text
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<server-only service role key>
CRON_SECRET=<random secret of at least 32 characters>
```

The merchant Vercel Cron route deletes abandoned, unsubmitted uploads after 24 hours and decided merchant application documents 30 days after the review decision (within 24 hours after the 30-day mark). It also clears the stored object path and records an audit event. The required production `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` were found empty in the Vercel environment inventory on 2026-12-10; the route will return 503 until both server-only values are set. The private bucket and policies exist, and the current database contains no merchant identity uploads.

## Private rider application verification

The five-step rider application stores ID, face and vehicle photos in the private `rider-application-documents` Supabase Storage bucket. It uses the same server-only Vercel variables above. Emergency contact name and phone are required and persisted to the application details and rider profile for applicant/admin operations; they are not included in the public rider view. A separate daily Cron route deletes abandoned uploads after 24 hours, ID photos 30 days after a decision, and face/vehicle photos within 30 days after rejection or rider access ending. The route removes stored paths and records cleanup audit events. Approved rider photos remain private while access stays approved.

The rider verification migration is already recorded in the linked production migration history; its application columns and the private `rider-application-documents` bucket/policies are present. No rider profiles or uploaded rider identity/face/vehicle files currently exist. Keep the application closed to real riders until authenticated upload/review is tested and the production `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` are set and both cleanup Cron routes have been verified.

## Supabase Auth redirects

In the Supabase Dashboard for UNIVERY, set the Site URL to the verified production URL. Add the production and local app URLs to the allowed redirect list, including:

```text
https://univery.vercel.app/**
http://localhost:4173/**
```

For Google OAuth, configure the same production/local JavaScript origins in Google Auth Platform and use Supabase's callback URL:

```text
https://xjdxzwwbltifrzxwvmhj.supabase.co/auth/v1/callback
```

Replace the production origin if Vercel assigns a different domain. Hosted Auth settings have not yet been verified through the connected Supabase management interface.

## Current deployment state

The production Vercel project is connected to `williamsjaspermillionaire-commits/univery`. On 2026-12-10, production deployment `dpl_GMBq4wm3p4uc86NCtpyMHDKqcYFF` reached `READY` from commit `4b6568b2886296efb7f14ac015211fc70da33044`, and the `https://univery.vercel.app` alias was verified serving the updated frontend bundle. GitHub's Verify UNIVERY and UNIVERY CI workflows passed for this commit. Authenticated browser QA, OAuth callback, payment, email delivery, and document-cleanup Cron execution are still unverified.

The production Vercel environment inventory shows `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` are empty. Do not paste either secret into source code, chat, or a `VITE_` variable; add them directly through Vercel's secure Production environment settings.

## Supabase migrations and Edge Functions

Use the pinned local CLI from the repository root:

```sh
npm exec -- supabase migration list --remote
npm exec -- supabase db push --remote --dry-run
npm exec -- supabase functions list
```

Review each pending migration before applying it. Never use `db reset` against production. Edge Function secrets must be configured with the Supabase CLI or Dashboard secret manager and must not be committed.
