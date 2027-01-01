# Admin navigation logout

Branch `fix/admin-sidebar-logout`, based on main `7d3a709e9428a84e80655db743759c96c7d786f0`.

Adds a persistent Log out button under the identity details in the desktop admin sidebar and below the scrolling links in the mobile drawer. The collapsed rail uses a named, titled logout icon with a 44px target. Mobile always keeps the full label. The original header Sign out control remains available. All controls share the existing auth sign-out flow, including realtime subscription cleanup and the redirect to `/admin/login`.

Validation

- `npm test` — all 338 tests passed.
- `node --check src/admin-access.js` — passed.
- `npm run build` — passed with existing Vite large-chunk warnings.
- `node --test qa/pwa-build-regression.mjs` — both checks passed.
- `QA_SCREENSHOTS=qa/admin-logout python qa/admin_layout_regression.py` — all 5 browser regressions passed. The new logout test covers expanded desktop, collapsed desktop and mobile; verifies a visible 44px target within the viewport, the Supabase logout POST, redirect to admin login and removal of admin navigation. Existing collapse, mobile focus, resize and keyless-map checks also passed.
- The logout-only test was rerun to capture stable screenshots with animations disabled.

Browser tests use system Chromium, a synthetic staff session and intercepted fixture APIs. No real account was signed out and no production records or permissions were changed.

Screenshots

- `logout-expanded.jpg`, `logout-collapsed.jpg`, `logout-mobile.jpg` show the actual app under the synthetic fixture.
- `button-*.png` are direct browser captures of the corresponding logout controls.

![Expanded sidebar](logout-expanded.jpg)
![Mobile menu](logout-mobile.jpg)
