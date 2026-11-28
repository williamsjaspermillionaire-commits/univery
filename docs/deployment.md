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

The repository's Vercel build configuration is ready, but this workspace has no `.vercel/project.json`, no Vercel CLI, and the Vercel connection currently requires approval for the `williamsjaspermillionaire-commits` team. No production deployment has been made or verified from this checkout. Once team access is approved, inspect the project and production branch, set the two browser variables, deploy the verified `main` revision, and test deep-link refresh plus Supabase Auth redirects at the resulting URL.

## Supabase migrations and Edge Functions

Use the pinned local CLI from the repository root:

```sh
npm exec -- supabase migration list --remote
npm exec -- supabase db push --remote --dry-run
npm exec -- supabase functions list
```

Review each pending migration before applying it. Never use `db reset` against production. Edge Function secrets must be configured with the Supabase CLI or Dashboard secret manager and must not be committed.
