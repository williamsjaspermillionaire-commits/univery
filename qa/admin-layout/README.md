# Admin sidebar and campaign layout repair

Branch `fix/admin-sidebar-layout`, based on main `9641a6405c871f0551de87ac411353160e25a278`. This change is independent of the map draft PR.

## Reproduction and cause

The baseline failed the new browser regression at 1440, 1240 and 1024 pixels. Collapsing the sidebar left it 248px wide because a global `!important` width defeated the collapsed rule. Meanwhile, the main content moved to a 76px offset and navigation labels were hidden. This reproduced the reported overlap and single-letter navigation.

The sidebar and content now share one CSS width variable, set to 248px when expanded and 76px when collapsed. The collapsed brand and toggle stack inside the rail, navigation uses original inline SVG icons with accessible link names and tooltips, and expanded/mobile navigation keeps full labels. The toggle title also follows its state.

The mobile drawer now has fixed positioning through the full 900px breakpoint, a bounded scrollable navigation area, focus containment, Escape/backdrop dismissal, focus restoration, background isolation and desktop resize cleanup. The campaign form has associated labels, compact consistent spacing and grouped Save/Clear actions. Campaign validation, permission checks, RPC payloads and payout safeguards are unchanged.

## Verification

- `npm test` — 336 passed on this branch.
- `npm run build` — passed with existing Vite large-chunk warnings.
- `node --check src/admin-access.js` — passed.
- `node --test qa/pwa-build-regression.mjs` — 2 passed.
- `QA_CHROMIUM=/usr/lib/chromium/chromium QA_ENGINE=chromium QA_NATIVE_ENGINE_ONLY=1 python qa/browser_regression.py` — 8 existing browser workflows passed.
- `QA_SCREENSHOTS=qa/admin-layout python qa/admin_layout_regression.py` — 3 tests passed. Regression coverage includes expanded/collapsed desktop at 1440/1240/1024/901px, light/dark appearances, mobile/tablet at 320/390/820/900px, full labels, no sidebar overlap, bounded controls, preserved unsaved form contents, associated field labels, keyboard focus, Escape and resizing back from an open drawer to desktop.

Browser checks use system Chromium with a synthetic staff session and intercepted read-only fixture APIs. External requests are blocked. No real campaign was saved, no account permissions changed, and no database or payment was touched. These are viewport tests, not physical-device or Safari certification. Screenshot captures use reduced motion to show settled content.

## Evidence

`before-collapsed-1440.jpg` captures the actual baseline app with the synthetic staff fixture before the fix. Other files show the patched app with the same fixture. The entered campaign name is unsaved synthetic text.

![Before, overlapping sidebar](before-collapsed-1440.jpg)
![After, collapsed rail](collapsed-1440.jpg)
![After, expanded sidebar](expanded-1440.jpg)
![After, light appearance](expanded-1240.jpg)
![After, small-screen campaign form](mobile-form-320.jpg)
![After, tablet menu](mobile-menu-820.jpg)
