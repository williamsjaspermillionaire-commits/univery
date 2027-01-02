# V3.0 implementation tracker

Goal: deliver the 33-item [roadmap](v3-roadmap.md), in priority order, with evidence per item. Implementation is separate from production deployment. No feature is complete until its acceptance checks pass; provider-dependent verification stays explicit.

Base: `914e873cc9b722f946d6accac4123c6ace9a027f`. Branch: `feat/v3-roadmap-p0`.

| ID | Improvement | State | Evidence / next step |
|---|---|---|---|
| 01 | Replace snapshot-derived business totals with server aggregates. | Implemented; local verification passed | PostgreSQL 17 integration/RLS fixture, 357 Node tests, production build, two new browser cases and existing workflow suite; reviewed migration/deployment still required. See qa/partner-summaries/README.md. |
| 02 | Complete and verify notification delivery. | Implemented locally; provider verification blocked | Consent-aware queue, bounded retries, lease fencing, sender and device readiness; SQL concurrency/RLS tests, 369 Node tests, two browser viewports, build and PWA checks. No credentials or scheduler configured and no real push sent. See qa/notification-delivery/README.md. |
| 03 | Expose payment recovery and reconciliation. | Implemented locally; provider verification blocked | Owned-order status check, finance-only paginated exception queue, private audit/throttle. 378 Node tests, PostgreSQL grants/filter/queue checks, two browser cases across 390/dark and 1440/light, build/PWA and eight existing workflows passed. Sandbox/provider and reviewed migration remain release gates. See qa/payment-recovery/README.md. |
| 04 | Close the support/refund loop. | Implemented locally; reviewed integration required | Durable order-linked cases, public/internal conversations, safe retries, reopening and generic inbox links; refund safeguards preserved. 384 Node tests, PostgreSQL ownership/privacy/idempotency checks, mobile/desktop browser cases plus existing eight workflows, build/PWA passed. See qa/support-cases/README.md. |
| 05 | Make tracking uncertainty and failed handovers explicit. | Implemented locally; reviewed integration required | Saved pins, bounded non-blocking routes, silence expiry/connectivity states, actual GPS-fix timestamps (old heartbeat removed), permission-loss cleanup and safe handover cases. 394 Node tests, isolated PostgreSQL role/state/idempotency checks, four Chromium cases, production/PWA build and existing eight workflows passed. See qa/tracking/README.md. |
| 06 | Compress the signed-in mobile header. | In progress | Next: prioritize delivery location, active order, a compact category strip and the first store at 390×844. |
| 07 | Give delivery location a campus-specific flow. | Queued | Not implemented by this phase yet. |
| 08 | Show early eligibility and fee feedback. | Queued | Not implemented by this phase yet. |
| 09 | Standardize useful store cards. | Queued | Not implemented by this phase yet. |
| 10 | Improve product/menu details. | Queued | Not implemented by this phase yet. |
| 11 | Make search address the task. | Queued | Not implemented by this phase yet. |
| 12 | Add a persistent but unobtrusive bag summary. | Queued | Not implemented by this phase yet. |
| 13 | Make checkout one clear review screen. | Queued | Not implemented by this phase yet. |
| 14 | Design distinct loading, empty, error and offline states. | Queued | Not implemented by this phase yet. |
| 15 | Make tracking an order workspace. | Queued | Prioritize current state/map/actions and support history; preserve an immutable pickup snapshot for future orders rather than relying on current storefront coordinates. |
| 16 | Show approved closed stores deliberately. | Queued | Not implemented by this phase yet. |
| 17 | Consolidate the visual system. | In progress | Fixed admin reduced-motion transition overlay and duplicate filtering on server-paginated payment tables; full system audit still queued. |
| 18 | Strengthen accessibility and input handling. | In progress | Support drawer scrolling, readable dark-mode form controls, draft/focus retention and native staff dialog verified. Full-platform audit still queued. |
| 19 | Merchant order board with explicit work states. | Queued | Not implemented by this phase yet. |
| 20 | Merchant setup and stock controls. | Queued | Not implemented by this phase yet. |
| 21 | Rider offer and active-delivery workspace. | Queued | Not implemented by this phase yet. |
| 22 | Backend pagination/search across partner and admin lists. | Queued | Not implemented by this phase yet. |
| 23 | Admin exception-first operations view. | Queued | Not implemented by this phase yet. |
| 24 | Search people/orders by understandable identifiers. | Queued | Not implemented by this phase yet. |
| 25 | Make partner finances and ambassador rewards auditable. | Queued | Not implemented by this phase yet. |
| 26 | Scheduled delivery and customer pickup. | Queued | Not implemented by this phase yet. |
| 27 | Grocery substitutions and partial unavailability. | Queued | Not implemented by this phase yet. |
| 28 | Offers and loyalty. | Queued | Not implemented by this phase yet. |
| 29 | Controlled discovery ranking and verified reviews. | Queued | Not implemented by this phase yet. |
| 30 | Courier batching or multi-store combined delivery. | Queued | Not implemented by this phase yet. |
| 31 | Onboarding/install and native-app refinement. | Queued | Not implemented by this phase yet. |
| 32 | Performance, maintainability and product measurement. | Queued | Not implemented by this phase yet. |
| 33 | Bring operational documentation up to date. | Queued | Not implemented by this phase yet. |

## Known constraints

- No production DDL has been applied for this roadmap.
- New push delivery, provider payment reconciliation and later scheduling/offer rules require separate readiness evidence.
- The existing service worker containing legacy Firebase client configuration will not be uploaded as part of unrelated changes.
