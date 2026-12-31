# Release QA matrix (baseline `24c352a`)

Run from checkout root with Node 20+. This matrix deliberately has no production writes or real account credentials.

## Commands and evidence

- `npm ci`: PASS (121 packages, package installation warnings only).
- `npm test`: PASS (286/286). Distinguish source/static contracts and unit fixtures from real account end-to-end verification. Existing schema tests cover RLS and client role gates; real RLS and policy enforcement still needs an isolated database.
- `npm run build`: PASS (91 modules; Vite warns largest asset ~712kB JS before gzip; CSS ~452kB).
- `node --test qa/pwa-build-regression.mjs`: baseline 1 pass / 1 fail. Entry assets and manifest icons exist, but the original service worker does not precache the production entry JS/CSS from the generated HTML. Keep this failing test as a reproduction until the PWA fix lands. This is an isolated VM test using actual dist files, not an offline browser test.
- `qa/browser_regression.py`: Python syntax validated, **not executed successfully**. System Chromium wrapper exists but references a missing executable; official Playwright binary download returned HTTP 403. WebKit engine is unavailable to Playwright in this environment. No actual desktop, iOS, Android or tablet browser test passed here.

## Safe isolated browser regression harness

Install official Playwright Python and browsers in an approved development environment (`python -m playwright install chromium webkit`). Never use production env credentials. Start the local-only synthetic dev server in a terminal:

```sh
VITE_SUPABASE_URL=https://univery-qa.invalid \
VITE_SUPABASE_PUBLISHABLE_KEY=qa-local-regression-token \
npm run dev -- --port 4917 --strictPort
```

In a separate terminal with the same loopback network:

```sh
QA_ENGINE=chromium python qa/browser_regression.py
QA_ENGINE=webkit python qa/browser_regression.py
# If using installed system Chrome/Chromium, set QA_CHROMIUM=/path/to/binary.
```

The test intercepts the synthetic Supabase host, provides generated fake IDs and sessions, rejects external network traffic, mocks payment initialization failure, and does not use production credentials, checkout, or user records. It is an **unexecuted test draft** until browser engine availability is restored; fix test-fixture/locator assumptions against the tested implementation rather than ignoring failures. Chromium iPhone/tablet device profiles test viewport/touch only, not iOS Safari. WebKit engine emulation is a useful browser-engine comparison but not a physical device. The browser harness disables service-worker traffic by design; use separate PWA install/offline test below.

## Release gates

| Surface | Local evidence | Required staged / device verification |
|---|---|---|
| Public home, navigation, 3D | Existing motion/airdrop and public-home node tests passed; browser unrun. | Desktop Chrome at 1440×900 and 1024×768; Android Chrome Pixel 7; iPhone Safari 390×844; iPad Safari both orientations. Scroll entire 3D timeline with reduced-motion on/off. Ensure fallback images show if model CDN is blocked and release sticky viewport at scene end. No blank hero, overflow, inaccessible controls or clipped navbar. |
| Registration/auth | Existing password strength, identity, auth storage unit tests passed. Browser harness covers invalid registration, fake signup verification, third-party CDN blocked. | Isolated stage disposable email accounts: valid/invalid signup including duplicate, denied/confirmed email, recovery link, resend cooldown, expired callback, optional avatar, student/nonstudent onboarding, OAuth success/cancel, remember vs current-session storage. Never use real accounts in this QA. |
| Roles | Unit/static role and schema checks passed; synthetic browser harness exercises role CTA routing and denied customer-to-merchant switch. | Staged customer requests merchant/rider/ambassador; pending routes and rejection/resubmission, approved switch and independent permissions, refresh persistence. Ensure role metadata cannot self-approve; direct URL/API requests by wrong user rejected by database. Use two disposable users; no real ID documents. |
| Customer checkout | Pricing/cart/order unit tests and webhook signature tests passed. Synthetic preloaded cart/browser failure recovery unrun. | Test-mode only: approved store/item, cart edits, unavailable item, address permission denied/invalid, delivery zone in/out, immutable quote and totals, payment success/failure/cancel/resume, duplicate initialization/webhook replay, order reconciliation; cross-account order visibility rejected. No live money. |
| Admin/access/logout | Existing static admin/access/roles tests passed. Anonymous admin guard and mock customer logout browser harness unrun. | Stage: no session and customer denied, approved staff sees only authorized pages, blocked RPC even if direct URL, owner/staff logout returns login, reload/back cannot reopen private pages. Use dedicated staged staff fixtures; never production owner credentials. |
| Theme and controls | Existing shared CSS/motion source tests passed. Browser harness exercises profile light→dark, role CTA via public site. | System/light/dark; toggle, reload, profile, logout, login; inspect contrast/readability in all modes, focus keyboard, dialog dismissal, rotation, safe areas, touch targets, no sideways page scrolling. |
| PWA | Manifest physical assets pass; cold cache baseline regression FAIL. | Clean-browser install from production-like build with fake/offline stage only; verify service worker ready and offline navigation with no prior bundle HTTP cache, assets loaded, offline login/checkout fail closed, reconnect and update, no auth/private/API caching. iOS Add to Home Screen Safari instructions and actual install, Android Chrome install UI; browsers that do not support install should show correct manual guidance. |
| Native Expo | Root `node --test` included four secure-session unit tests. Native typecheck/build and real device runtime not part of browser baseline. | Run mobile `npm ci`, `npm run typecheck`, `npm test` in isolated clone; EAS Android/iOS builds and real-device auth/order/profile/logout with disposable stage accounts and no real payment. Native feature parity is not established. |

**No production-read/write, payments, documents or user-specific credentials were used by this lane.** Do not mark any unrun row as passing; do not claim browser/physical device coverage from unit/static checks.

## Integrated UI release candidate (2026-12-31)

- Combined changes: full five-chapter aircraft/cargo/parachute/runway sequence preserved; first-frame poster and context-loss fallback, mobile geometry and motion preference, global appearance selector, auth/onboarding UI fixes, role-state isolation, location controls, PWA shell precaching, defensive hosting headers.
- Integrated `npm test`: **308/308 passed**. `npm run build`: **passed**, with an existing large-entry-bundle warning (compared with baseline, about 720 kB JS and 468 kB CSS uncompressed). `node --test qa/pwa-build-regression.mjs`: **2/2 passed** against the generated production bundle. Python browser harness syntax: passed.
- Real browser preview: local browser executable unavailable; official installer HTTP 403. Remote cloud browser cannot reach local loopback preview. Await the authorized Vercel PR preview for browser smoke testing. No physical-device or full renderer success claim.
- Backend remains deliberately untouched pending configured stage services and explicit test-mode credentials. Confirm merchant pickup-code RPC remains authorized after rider assignment, across two separate accounts, before live fulfilment. Confirm email/OAuth, Cloudinary upload policy, delivery coverage, sandbox payment/webhooks/refunds, role-specific access, and secure secret configuration. User confirmed current data are for testing; no live records or payment operations were modified during this UI patch.
