# CodeByWilliams design review

The supplied Master UI/UX Design Laws guide this review. The framework's colour examples, layout references and motion timings are recommendations. UNIVERY retains its lime delivery identity and existing commerce workflows.

## Changes made

- Self-hosted the Manrope variable font with its SIL license. Open counters support small interface text, and the same family now connects headings, navigation and body copy.
- Simplified service sections and chapter captions. Removed the decorative flight badge and glowing location marker while retaining chapter progress and the skip control.
- Added an opaque header fallback for browsers without backdrop filtering and explicit focus borders in forced-colour mode.
- Fixed an empty-bag race when store data arrives after the bag opens. A delayed-catalogue regression verifies recovery.
- Removed the live-region attribute from the entire application root. Existing status messages retain their own announcement roles.
- Kept focus within account, address and cart drawers. Background content becomes inert, focus survives drawer replacement, and closing returns focus to the initiating labelled control.

## Evidence against the 34-item checklist

“Covered” means the listed implementation or synthetic browser evidence was checked. It does not imply a complete usability study or WCAG conformance certification.

| Area | Criterion | Evidence or remaining work |
| --- | --- | --- |
| UX | Intuitive navigation | Covered by customer, partner and limited-staff browser scenarios |
| UX | Simplified decisions | Per-store checkout and role-specific navigation retained |
| UX | Accessible interaction targets | Main actions use approximately 44px targets. A complete target audit remains open |
| UX | Clear feedback | Status messages and checkout provider failure tested |
| UX | Meaningful progress | Scroll chapter updates and onboarding progress retained |
| UX | Reduced cognitive load | Removed redundant flight badge and decorative markers |
| Visual | Original art direction | Branded cargo aircraft, campus setting and lime identity retained |
| Visual | Intentional typography | Licensed Manrope served locally with system fallback |
| Visual | Consistent spacing | Existing spacing tokens retained. Full legacy CSS consolidation remains open |
| Visual | Strong hierarchy | Responsive headline, primary action and chapter captions inspected |
| Visual | Balanced composition | Desktop, tablet, portrait and landscape captures |
| Visual | Coherent colour system | Light, dark and system theme browser checks |
| Visual | No generic aesthetics | Service sections and chapter chrome simplified. Further editorial review remains subjective |
| Motion | Purposeful animation | Parcel release explains the delivery story |
| Motion | Spatial continuity | Existing deterministic pose and exact landing tests |
| Motion | Complete component states | Loading, empty and provider failure fixtures covered. All provider combinations remain open |
| Motion | Natural transitions | Existing scroll easing and interruption behavior retained |
| Motion | Reduced motion | Static landing and normal document flow tested |
| Access | Mobile-first layouts | Small phone, phone, tablet and landscape inspection |
| Access | Keyboard accessibility | Drawer containment, Escape and focus return added to browser QA |
| Access | Screen-reader support | Removed page-wide announcements. Assistive technology testing remains open |
| Access | Accessible contrast | Palette and focus refinements present. Comprehensive WCAG contrast measurement remains open |
| Access | No unintended overflow | Synthetic browser checks and narrow homepage inspection |
| Engineering | Optimized performance | Local assets and event-driven rendering retained. Production field CWV data unavailable |
| Engineering | Functional integrations | Synthetic fixtures and earlier read-only Supabase inspection. Provider end-to-end checks remain blocked |
| Engineering | Error recovery | Unavailable payment provider and stale quotes covered |
| Engineering | Secure architecture | Existing role guards and backend safeguards retained |
| Engineering | Cross-browser testing | Chromium checked. Safari and Firefox remain open |
| Engineering | Production readiness | Build and tests checked. Hosted verification and release approval remain open |
| Final | No placeholder content | No fabricated listings introduced. Existing pre-launch legal fields require owner completion |
| Final | No broken buttons | Major synthetic flows covered. Exhaustive authenticated provider checks remain open |
| Final | No fabricated claims | No reviews, usage figures or delivery estimates invented |
| Final | Visual inspection | Screenshots in qa/flight document the inspected viewports |
| Final | Complete user journeys | Synthetic customer and partner paths covered. Real multi-account dispatch, sandbox payment and notifications remain open |

## Scope and release limits

This review adds to PR #11 on feature/campus-flight. Production is unchanged. Vercel preview access requires an authorized identity for the owning scope. Hardware GPU rendering, physical devices, real-user Core Web Vitals, full screen-reader evaluation and hosted payment, email and push verification remain unverified. The earlier qa/flight/README.md records backend and provider constraints.

## Validation for this revision

- Node suite passed all 334 tests.
- Production build and both PWA cold-install checks passed. The existing JavaScript bundle-size warning remains.
- Eight Chromium synthetic scenarios cover public registration, customer checkout failure, approved partner screens, limited staff access, WebGL fallback, reduced motion, system theme changes and drawer focus behavior.
- Narrow viewport checks at 320px and 390px and a desktop check at 1440px confirm no horizontal overflow and the local Manrope font in computed styles.
- Updated captures are in [qa/flight](../qa/flight), named framework-320.jpg, framework-390.jpg and framework-1440.jpg. These three captures exercise the illustrated WebGL fallback. The earlier software WebGL screenshots remain available separately.
