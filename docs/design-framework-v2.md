# CodeByWilliams framework v2 applied to UNIVERY

This supplements the existing 34-item design audit with the supplied sections 20–25. The pasted text is the reference. The six underlying videos were not supplied or independently reviewed in this pass.

## Rendering and motion

The Three.js scene now combines warm directional sunlight, cool sky fill, a clear-coated painted airframe, optional environment reflections and soft shadows. A small exponential fog term adds depth. It is a lightweight approximation, not volumetric scattering.

At 900px width and above, with at least four reported CPU cores and 4 GB device memory, the scene can use a 128px prefiltered studio environment and one 1024px shadow map. Unknown device limits, software renderers, small viewports and reduced motion use direct lighting. Software renderers are identified locally through WebGL capability information. Nothing is sent to a provider. Existing pixel-count limits remain in place. All rendering continues to follow scroll events, with no continuous render loop or added launch delay.

The existing reduced-motion landing, reversible parcel timeline, illustrated fallback and navigation remain intact. GPU resources, including shared geometry, materials, shadow targets and the environment target, are released on disposal. No paid rendering service or new dependency was introduced. The environment helper is included in the existing MIT-licensed Three.js package.

Full-screen motion blur and bloom were omitted because they add rendering and memory cost and can reduce text and parcel clarity. No soundtrack was added. The native startup flow already waits for actual session initialization without an artificial timeout, so no decorative splash gate was added.

## App Store submission review

Reviewed against Apple's current [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), particularly sections 2.1, 3.1.3(e), 4.8 and 5.1.1(v). This is a source review. No native binary, App Store Connect submission or real reviewer account was tested.

| Supplied checklist item | UNIVERY status and next verification |
| --- | --- |
| Digital purchase payments | Current scope is physical campus goods and delivery. Verify the applicable physical-goods rules. Reassess if digital goods are introduced |
| Sign-in options | Native email sign-in exists. Evaluate section 4.8 if qualifying third-party login is added |
| Account deletion | No native account-deletion UI found. This remains a submission blocker for an app supporting account creation |
| Native functionality | Expo screens exist for onboarding, catalogue, account and orders. Physical-device inspection remains required |
| Reviewer credentials | Not available in this task. Provision a dedicated authorized test account before submission |
| iPad layouts | supportsTablet is enabled. Actual iPad layout checks remain open |
| Accurate store screenshots | Existing web screenshots are not App Store submission assets. Capture the final native binary on supported devices |
| Complete screens | Native workspace remains an initial slice, as stated in mobile/README.md. Finish intended submission scope before review |
| Customer support | Native support access needs completion and verification against a monitored contact |
| Content reporting | Assess where user-generated content is exposed in the submitted native app and provide reporting where required |
| Purchase restoration | No native in-app purchases found. Reassess if restorable purchases are added |
| Paid feature disclosure | Verify merchant, delivery and service charges in the final native checkout. No paid native feature claim is made |

## Verification boundaries

CPU tests verify adaptive quality, shared-resource cleanup, deterministic poses, release continuity, viewport framing and exact touchdown. Browser evidence distinguishes software WebGL from hardware GPU verification. Physical GPU performance, real-user frame delivery, iPad behavior and App Store acceptance remain unverified.

The change is developed on feature/cinematic-rendering-v2 for review. The earlier authorization to merge PR #11 was specific to that release. This follow-up does not modify production or Supabase migration history.

## Results

- All 336 Node tests passed, including adaptive quality and disposal coverage.
- All eight synthetic browser workflow scenarios passed with the automatic rendering policy.
- Production build and both PWA checks passed. The existing bundle-size warning remains.
- Chromium SwiftShader rendered the detailed desktop and standard mobile paths. The local harness explicitly opts into costly effects to test them under software rendering. The production default uses the lighter path for software devices. The rendering harness passed reverse scrolling, context loss, skip and reduced motion.
- [Before/after screenshots and reproduction steps](../qa/cinematic/README.md) are included for review.
