# Campus flight review

Base commit `adc3ae20593e910afb3380ce18fe7cb82d61169d`. The two referenced patch files were unavailable. This branch implements the changes directly on that baseline.

## Visual comparison

Chromium 156 rendered the production-format homepage bundle with a synthetic Supabase endpoint. SwiftShader supplied WebGL2 in software. Network isolation blocked the baseline's remote sky image. The revised page serves the same photograph locally. The screenshots compare the same viewport sizes with external requests blocked.

| Screen | Before | After |
| --- | --- | --- |
| Desktop | ![Original desktop](before-1440-0.jpg) | ![Updated desktop](final-1440-0.jpg) |
| Phone | ![Original phone](before-390-0.jpg) | ![Updated phone](final-390-0.jpg) |

[Tablet](final-820-0.jpg) · [Landscape](final-844-0.jpg) · [Release](final-1440-40.jpg) · [Touchdown](land-1440-100.jpg) · [Phone touchdown](land-390-100.jpg)

## Review steps

1. Use the local synthetic environment in [the QA guide](../RELEASE-QA.md). Run `QA_CHROMIUM=/usr/bin/chromium QA_SCREENSHOTS=/tmp/views python qa/browser_regression.py` with Playwright installed. The browser fixture intercepts account, catalogue, address, partner, notification and order requests. It simulates an unavailable payment provider.
2. Scroll in both directions through the cargo hold, opening ramp, release, canopy and campus landing. Verify the parcel meets the pad and the site continues normally. Use Skip animation with the keyboard. Disable WebGL, then enable reduced motion and check the static landing.
3. Check [registration](register.jpg), [checkout](cart.jpg), [merchant inventory](merchant.jpg), [rider earnings](rider.jpg), [ambassador referrals](ambassador.jpg) and [limited staff](staff.jpg). The fixture grants only the selected roles. The admin case grants order access and checks that staff administration is absent.
4. From the repository root run `npm ci`, `npm test`, `npm run build`, `node --test qa/pwa-build-regression.mjs` and `npm audit --omit=dev`. For the Expo workspace run `npm ci`, `npm run typecheck` and `npm test` inside mobile. Expo lint was checked on an isolated copy because Expo generates missing lint configuration and installs dependencies on first run.

## Operational checks

Read-only checks matched the deployed web client to the existing UNIVERY Supabase project. All 73 public tables had RLS enabled. The catalogue contained 200 available products, 200 inventory records and 51 approved merchants. Orders and user notifications were in the Realtime publication. Anonymous callers lacked execute grants for the onboarding, role application and review, quote, order, rider submission and customer confirmation routines checked. These checks do not establish row-by-row authorization or successful cross-account delivery.

The connected Vercel identity returned HTTP 403 for the owning scope. No environment settings were changed. Verify preview environment isolation, the optional upload and maps configuration, test-only Paystack keys, webhook verification, email delivery, notification sending and multi-account dispatch before release. Use the existing launch checklist in [the connection audit](../../docs/production-connection-audit.md). Legal copy is still marked pre-launch. No production payment, data write, migration, merge or promotion was performed.
