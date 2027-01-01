# Free campus map integration

Branch `fix/free-campus-map`, based on main `dbeb4d9c9c15b169c9f21ee7ef1034253e4f8cdb`. Supersedes the unfinished vector-map draft PR #13 and preserves the production admin layout fix from PR #14.

## Provider choice

Official sources checked during implementation

| Option | Account or key | Rendering | Decision |
| --- | --- | --- | --- |
| [OpenStreetMap standard tiles](https://operations.osmfoundation.org/policies/tiles/) with Leaflet | None | 2D images, works without WebGL | Default for the campus, delivery and admin rider maps |
| [OpenFreeMap](https://openfreemap.org/) | None; public instance advertises no view/request limits | Vector styles typically rendered with WebGL | Valid free alternative, but the earlier renderer failed in this browser without WebGL2 |
| Geoapify | Existing authorized key | Optional raster tiles, geocoding and routing | Retained when explicitly configured; no new account, key or billing setup |

OpenStreetMap standard tiles are donation-funded, best-effort and have no SLA. Commercial access can be withdrawn under the tile policy. This is a free interactive map integration, not a promise of unlimited traffic or guaranteed delivery infrastructure. For growth or an availability commitment, switch to an appropriately hosted provider or operate your own tiles.

## Behavior and configuration

- Default `VITE_MAP_TILE_PROVIDER=osm`. Street maps need no API key. `geoapify` explicitly selects the existing authorized Geoapify raster provider, and falls back to OSM when no key is configured.
- Bundle Leaflet 1.9.4 locally. Remove the MapLibre dependency and WebGL bridge. The lazy map JS chunk is now about 149 KB / 43 KB gzip, compared with about 1.19 MB / 318 KB gzip in the vector draft.
- Fix the invalid Leaflet bounds-method call and the compatibility renderer's native Web Mercator scale. Preserve real zoom/pan, keyboard panning, service bounds, reset controls, search, filters and named pins.
- Open the directions chooser without requesting GPS. External Google Maps directions work without a UNIVERY routing key. In-app routing and address geocoding still require an authorized provider; no public demo routing endpoint is substituted.
- The admin rider map lazily loads the same library, shows streets without a Geoapify key and still omits stale/unavailable rider locations. No rider permissions or freshness conditions were relaxed.
- Tile loading never replaces the delivery map's uncertain-location warning. When a provider is unavailable, show a visible warning while keeping campus pins usable.
- Improve directory controls, mobile layout and dark-mode contrast from the earlier map draft.

## Tile policy implementation

Use exactly `https://tile.openstreetmap.org/{z}/{x}/{y}.png`, visible linked contributor attribution and a report-map-issue link. Map images use `strict-origin-when-cross-origin` referrer policy; the production site's existing header uses the same policy. Browsers use their normal User-Agent and HTTP cache. No proxy, cache-busting query, cache override or offline map download is introduced. The service worker ignores cross-origin requests. Leaflet requests the visible viewport with `keepBuffer: 0`, idle updates and no intermediate zoom prefetch.

All automated viewport sweeps, pans and zoom tests intercept or block tile requests. Successful automated rendering tests use clearly marked synthetic tile images. The shared Chrome visual check viewed a real campus viewport and opened a place's details without an automated tile sweep. No customer account or private location was used.

## Validation

- `npm test` — 338 tests passed.
- Production build, syntax checks, production dependency audit and PWA build checks passed. Existing Vite large-chunk warnings remain.
- `python qa/map_regression.py` — four browser regressions cover 1440/820/390/320px, light/dark, blocked providers, search/empty/filter states, directions, no automatic GPS, native zoom ratios, keyboard/reset behavior, mock tiles without WebGL, and delivery uncertainty messaging.
- `python qa/admin_layout_regression.py AdminLayout.test_live_map_needs_no_key_and_omits_stale_locations` — verifies a keyless admin map, visible attribution, no Geoapify request, and that only the fresh available fixture rider is plotted.
- The eight existing workflows in `qa/browser_regression.py` cover checkout/provider errors, registration, access gates, staff access and partner workspaces using synthetic APIs.

Run browser checks with `QA_CHROMIUM=/usr/lib/chromium/chromium`; screenshots are optional via `QA_SCREENSHOTS=qa/free-map`. The fixture at `/qa/map-review.html?renderer=streets` uses public campus landmarks and no real account. `renderer=order` exercises an order with unknown exact locations. Omit the query to exercise the compatibility renderer. These fixtures are not Vite production entries.

## Screenshots

`live-streets.jpg` and `live-place-details.jpg` are real OpenStreetMap rendering in shared Chrome, with public landmark fixtures and no key. `before-map.jpg` reproduces the original broken renderer from main before this fix. `mock-tiles-*.jpg` explicitly show synthetic images, and `map-*.jpg` show the deliberately blocked-provider tests. Those automated screenshots must not be presented as successful live-provider rendering.

![Working free street map](live-streets.jpg)
![Place details on real streets](live-place-details.jpg)
