# Campus map repair review

Branch `fix/campus-map`, based on main `9641a6405c871f0551de87ac411353160e25a278`.

## Fixed behavior

- Bundle Leaflet 1.9.4, MapLibre GL 6.23.1 and their compatible bridge locally. Authentication continues immediately while the map chunk loads.
- Remove the invalid Leaflet `setMaxBoundsViscosity()` method call that stopped initialization. Set bounds viscosity through supported map options.
- Initialize the viewport before adding the GL bridge so unsupported WebGL is caught and the map can recover with pins and controls.
- Keep OpenFreeMap as the keyless vector basemap. Use Geoapify raster only with an existing configured `VITE_GEOAPIFY_API_KEY`. Remove anonymous CARTO tile URLs that returned key-required images. No provider credentials were added or changed.
- Correct compatibility-map Web Mercator scale. Tiles retain their native 256-pixel scale, zoom changes geographic coverage, and keyboard/drag panning moves the center within service bounds.
- Start around campus at street scale and add a Campus recenter control. Give map markers accessible place names.
- Open a travel-mode chooser when selecting a pin or result. Request GPS only after an explicit route or location action. Keep external Google directions available without in-app routing credentials.
- Improve directory spacing, map height, touch targets, mobile directions placement, dark-mode filter contrast and the directions link.
- Display an explicit street-map-unavailable state when neither vector rendering nor authorized raster tiles are available. Campus pins remain usable.

## Validation

- `npm test` — 338 passed.
- `npm run build` — passed. Vite warns about large chunks. The lazy map library chunk is approximately 1.19 MB before gzip, 318 KB gzipped.
- `npm audit --omit=dev --cache /tmp/npmcache` — 0 vulnerabilities.
- `node --test qa/pwa-build-regression.mjs` — 2 passed using the final production build.
- `QA_CHROMIUM=/usr/lib/chromium/chromium QA_ENGINE=chromium QA_NATIVE_ENGINE_ONLY=1 python qa/browser_regression.py` — all 8 existing synthetic browser workflows passed, including registration, role workspaces, checkout provider error and access gates.
- `QA_SCREENSHOTS=qa/map python qa/map_regression.py` — both new browser tests passed. Directory checks run at 1440, 820, 390 and 320 pixel widths across light/dark modes. Tests cover search/empty results, category filters, directions choice and closing, map panel bounds, no automatic GPS, unavailable routing, native zoom ratios and keyboard panning. External requests are blocked in these tests.
- Shared Chrome visual inspection verified the bundled Leaflet startup, readable fallback, directory and directions overlay against public landmark fixtures. No real account was accessed and no payment, database, production environment or deployment was changed.

## Screenshots

`before-map.jpg` recreates the baseline map service against the isolated fixture. It shows the blank compatibility basemap and compressed coordinate spacing. This is a reproduction, not a screenshot of a signed-in production account. The original provider also returned HTTP-success tile images stamped API KEY REQUIRED during investigation.

`after-map.jpg` shows the repaired desktop directory and usable pin/directions fallback in shared Chrome. `map-1440-light.jpg`, `map-820-dark.jpg`, `map-390-dark.jpg` and `map-320-light.jpg` are deterministic screenshots from the new tests with provider requests deliberately blocked. `map-coordinate-fallback.jpg` shows the compatibility renderer.

![Baseline reproduction](before-map.jpg)
![Desktop fallback after repair](after-map.jpg)
![Mobile dark fallback after repair](map-390-dark.jpg)

## Remaining review gates

The shared browser reports WebGL2 unavailable. A direct runtime request to the OpenFreeMap style endpoint returned HTTP 403, so provider access is also unverified from this environment. Actual GPU-rendered OpenFreeMap streets have **not** been verified. These screenshots intentionally show the graceful fallback and must not be presented as successful street-map rendering. Test OpenFreeMap rendering, attribution, pan/zoom and context loss on a WebGL2-capable browser before production approval. Real Geoapify routing/raster and authenticated production journeys remain unverified because authorized credentials/session were unavailable. No new provider key is required for the primary OpenFreeMap renderer.

Run the local fixture at `/qa/map-review.html?renderer=streets` to exercise bundled Leaflet and its vector renderer. Omit the query to exercise the coordinate compatibility renderer. The fixture uses public landmark coordinates and a synthetic read-only client and is not a Vite production entry.
