# V3 craftsmanship regression evidence

Base: `4cd2a3d7bee7d5e5546cfcfb0842ceb52d2798e2`.

All screenshots use local browser fixtures with external services blocked. The library photo is the existing local project asset. Remote editorial-image resolution tests use an explicitly synthetic SVG. Screenshots with empty remote photo panels are not evidence of live Unsplash availability.

## Evidence

- [Baseline mobile image failure](before-image-error-390.jpg): archived base source, same aborted library-image request, dark theme, 390px viewport.
- [Updated mobile image failure](image-error-390.jpg): descriptive accessible fallback replaces the broken image.
- [Mobile placeholder](placeholder-390.jpg) and [loaded mobile image](loaded-390.jpg): real BlurHash-to-image transition, reserved frame stays within one pixel in x/y/width/height.
- [Loaded desktop](loaded-1440.jpg): 1440px layout.
- [Branded social preview](../../public/social-preview.png): original 1200×630 asset.

The mobile captures are full-page images. The PWA installation prompt is existing application behavior. No real user data appears.

## Reproduction

```sh
npm ci
npm test
VITE_SUPABASE_URL=https://univery-qa.invalid VITE_SUPABASE_PUBLISHABLE_KEY=qa-local-regression-token npm run build
npm run preview -- --port 4917 --strictPort
# In another shell:
QA_SCREENSHOTS=qa/framework-v3 python qa/framework_v3_regression.py -f
QA_CHROMIUM=/usr/lib/chromium/chromium QA_ENGINE=chromium QA_NATIVE_ENGINE_ONLY=1 python qa/browser_regression.py
node qa/pwa-build-regression.mjs
npm audit --omit=dev
```

`qa-local-regression-token` is a synthetic fixture string, not a provider credential. The browser harness rejects external requests. Python Playwright and `/usr/lib/chromium/chromium` are required. Use a separate project preview port/process if another preview already exists; this run used Vite's `--bypass-lock` only to permit a second local preview on port 4917 alongside an existing port 4920 process.

New browser cases cover image loading/success/failure, unavailable canvas, stable layout, mobile/desktop overflow, light/dark/system aliases, high-DPI source selection, route metadata and interrupted transitions. Existing workflow coverage includes registration, checkout with provider failure, logout, partner workspaces, staff/guest boundaries, aircraft accessibility, theme/mobile navigation and PWA resources.

A stale development optimizer initially returned `504 Outdated Optimize Dep` after installing blurhash. Restarting the project's dev server resolved it. Final verification targets the compiled production bundle. The previous separate request-client PWA check stalled; browser-routed fetches now have explicit ten-second limits.

## Recorded results

- `npm test`: 341 passed, zero failed.
- Production build: passed; existing bundle-size advisory remains.
- New production-bundle browser regressions: 4 passed (81.922s).
- Existing production-bundle workflow suite, sequential final run: 8 passed (70.797s).
- Built PWA regression checks: 2 passed.
- `npm audit --omit=dev`: zero vulnerabilities.
- `git diff --check`: passed.

Overlapping earlier browser jobs produced timing failures and interleaved logs. The results above refer to distinct final logs and the complete sequential workflow run. No live payment/provider or hardware GPU validation is claimed. CI and preview deployment status are recorded in the pull request.
