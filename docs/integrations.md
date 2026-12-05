# Integrations and production configuration

## Supabase

Project: **UNIVERY**, reference `xjdxzwwbltifrzxwvmhj`. The browser uses the project URL and public publishable key. The campus directory migration is applied and recorded in the linked production project; both directory tables have RLS enabled. University of Port Harcourt / Choba is seeded.

Remote Auth provider settings, confirmation email delivery, recovery templates, rate limits, storage buckets, and allowed redirects were not exposed by the connected management tools. Verify them in **Supabase Dashboard → Authentication → Providers / URL Configuration / Email Templates / Rate Limits** before public signup. An end-to-end email or OAuth test has not been run; no test user was created.

## Maps and campus places

The website uses Leaflet with OpenStreetMap tiles, a Supabase `campus_locations` directory, and Geoapify walking routes. The public Explore map reads only active, verified directory entries inside the configured UNIPORT–Choba corridor; approved UNIVERY businesses are rendered separately. OpenStreetMap/Geoapify search results are private admin review candidates, not verified public locations. Provider object IDs prevent repeat imports; normalized-name matches warn reviewers, and possible duplicates require an explicit audited merge after source and coordinate review. No proximity-only automatic merge is performed.

The linked production project was missing `supabase/migrations/20261203152500_campus_location_directory.sql`: the browser client received PostgREST `PGRST205`/404 for both `campus_locations` and `campus_delivery_zones`. The migration is now applied and recorded. Its columns, indexes, anon/authenticated read grants, RLS policies, and required database dependencies were checked against production. The existing verified-and-active staff-recipient guard in `admin_set_staff_permission` was preserved while adding the `locations` permission.

The map has a curated nine-place seed in `supabase/migrations/20261205120000_seed_verified_choba_campus_locations.sql`. Coordinates and provider identities come from OpenStreetMap; place names were cross-checked against Google Maps, with official UNIPORT/IPES references where available. Google coordinates and place IDs are not stored. The migration is idempotent on the existing OSM identity constraint and marks only these source-checked records active and verified. It has **not been applied to the linked production project in this task**. The last verified production count remains **0 active verified public locations** and **0 active delivery zones**; therefore the hosted customer map has not yet been confirmed to display the seed pins. The signed-in customer UI still needs a browser check.

Seeded candidates, with coordinates from their cited OSM objects:
- Donald E. U. Ekong Library — university building, on campus — `4.9044198, 6.9208247` — [OSM relation 9324151](https://www.openstreetmap.org/relation/9324151), [official UNIPORT library references](https://www.uniport.edu.ng/library/), [Google Maps name search](https://www.google.com/maps/search/?api=1&query=Donald+Ekong+Library+University+of+Port+Harcourt).
- Institute of Petroleum and Energy Studies — university building, on campus — `4.8940715, 6.9158749` — [OSM way 501513118](https://www.openstreetmap.org/way/501513118), [official IPES site](https://ipes.uniport.edu.ng/), [Google Maps name search](https://www.google.com/maps/search/?api=1&query=Institute+of+Petroleum+and+Energy+Studies+University+of+Port+Harcourt). OSM retains the former “Institute of Petroleum Studies” name.
- University of Port Harcourt Teaching Hospital — health, nearby off campus — `4.8987921, 6.9285179` — [OSM relation 11844236](https://www.openstreetmap.org/relation/11844236), [Google Maps name search](https://www.google.com/maps/search/?api=1&query=University+of+Port+Harcourt+Teaching+Hospital+Rivers+State).
- Choba Market — public landmark, Choba — `4.8894311, 6.9005526` — [OSM node 5375675036](https://www.openstreetmap.org/node/5375675036), [Google Maps name search](https://www.google.com/maps/search/?api=1&query=Choba+Market+Rivers+State).
- Alakahia (also searched as Alakohia) — public settlement landmark — `4.8855830, 6.9259167` — [OSM node 501514587](https://www.openstreetmap.org/node/501514587), [Google Maps name search](https://www.google.com/maps/search/?api=1&query=Alakahia+Rivers+State).
- Mandela Block A — student hostel, on campus — `4.9007413, 6.9228701` — [OSM way 1418184364](https://www.openstreetmap.org/way/1418184364), [Google Maps name search](https://www.google.com/maps/search/?api=1&query=Nelson+Mandela+Hall+A+University+of+Port+Harcourt).
- Mandela Block C — student hostel, on campus — `4.9002850, 6.9236719` — [OSM way 1418184366](https://www.openstreetmap.org/way/1418184366), [Google Maps name search](https://www.google.com/maps/search/?api=1&query=Nelson+Mandela+Hall+C+University+of+Port+Harcourt).
- Mandela Block D — student hostel, on campus — `4.9001898, 6.9241427` — [OSM way 1418184367](https://www.openstreetmap.org/way/1418184367), [Google Maps name search](https://www.google.com/maps/search/?api=1&query=Nelson+Mandela+Hall+D+University+of+Port+Harcourt).
- Goodluck Jonathan Hostel — student hostel, on campus — `4.9035632, 6.9184685` — [OSM relation 9324177](https://www.openstreetmap.org/relation/9324177), [Google Maps name search](https://www.google.com/maps/search/?api=1&query=Goodluck+Jonathan+Hostel+University+of+Port+Harcourt).

Duplicate and exclusion notes: only one Choba Market point is seeded. A nearby OSM commercial way and another same-name feature roughly 1 km away were not merged or added without confirming they represent the same market. Omuoko is excluded for now: two same-name OSM nodes only about 30 m apart could not be resolved to a single physical identity, and Google Maps did not provide a matching place result during this research. A Google Maps search for Mandela Block B led to the Block C listing, so B was not added. The Google Maps hostel search also returned Uniport Hostel, Kwame Nkrumah Medical Hostel, Team Uniport Hostel and New Medical Hostel, but there was no unambiguous exact-name OSM feature to source their coordinates from; they remain excluded. Google Maps returned additional food businesses, but no exact-name OSM matches were found in the covered directory results; they remain excluded rather than using Google coordinates. These are curated pins, not an exhaustive area survey.

Map marker colors: black marks reviewed public places and other non-UNIVERY locations; UNIVERY merchant markers use the existing lime-green brand color. The Explore sidebar displays this legend.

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
