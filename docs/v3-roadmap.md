# UNIVERY — UI and functionality research and improvement roadmap

**Decision:** make UNIVERY feel like a dependable campus ordering service before adding more visual effects. Customers should quickly answer: **Can this store deliver to me? What will this cost? What is happening to my order? How do I get help?** Merchants, riders and administrators need equally clear next actions.

This is a research and planning deliverable. No application code, production configuration, provider credentials or data was changed for this report.

## 1. Scope and strength of evidence

The review covered **12 distinct consumer delivery-app listings**, selected public consumer/merchant/rider websites, **two fleet-management platforms**, USWDS pagination guidance and WCAG 2.2 guidance. Six publisher-supplied App Store promotional screenshots were inspected: Chowdeck, Heyfood, Glovo, DoorDash, Uber Eats and Instacart. These are marketing captures, not independently operated live apps. The Heyfood image provides limited in-app detail.

The Apple software-search API was queried in Nigerian, US and UK storefronts. Results were matched to the app name and publisher, deduplicated by app ID and separated from driver/shopper apps. Descriptions are **publisher claims**, not independent feature or service-quality verification. Listing availability does not establish delivery coverage in Choba.

This is a representative benchmark, not an exhaustive search of every app or website. No competitor account was accessed and no orders or payments were placed. Blocked pages were not bypassed. Detailed sources and access outcomes are retained in `source-index.json`, `app-store-search.json`, `curated-apps.json` and `screenshot-index.json` beside this report.

UNIVERY was compared against **main `914e873cc9b722f946d6accac4123c6ace9a027f`**, the production merge of PR #18. The local application files matched that revision. Repository code and existing QA captures were reviewed; live provider configuration and production database behavior were not re-audited. Older architecture documents contain pre-integration statements, so current code and the merged change take precedence.

## 2. What the benchmark shows

| Product and source | Supported observation from listing/site or promotional image | Implication for UNIVERY |
| --- | --- | --- |
| **C1 — [Chowdeck](https://apps.apple.com/ng/app/chowdeck-food-groceries/id1530676376)** · [website](https://chowdeck.com/) | Food and groceries, category browsing, delivery/pickup/scheduling claims, order updates. Inspected image shows address, search, categories, store photos, fee/time metadata and favourites. | Address-led discovery, strong merchant imagery and clear progress are core. Scheduling requires operational capacity, not just a button. |
| **C2 — [Heyfood](https://apps.apple.com/ng/app/heyfood-food-delivery/id1572221178)** | Listing describes local restaurant browsing, pickup, map tracking, estimated arrival, card/bank-transfer/USSD payments and coupons. Inspected image mainly promotes store variety. | Nigerian payment/recovery expectations and direct local-store discovery matter. Do not advertise payment methods before the provider enables them. |
| **C3 — [FoodCourt](https://apps.apple.com/ng/app/foodcourt-food-delivery/id1579693328)** | Listing describes curated meals, tracking, payment and products from several food brands in one order. | Curated campus discovery is useful. Combined fulfilment must be designed deliberately rather than copied into an independent-store marketplace. |
| **C4 — [Glovo](https://apps.apple.com/ng/app/glovo-food-grocery-delivery/id951812684)** · [website](https://glovoapp.com/en) | Address-first entry, multiple shopping categories, real-time tracking/support claims. Image shows search, categories, filters and product/store imagery. | Keep a recognizable shopping hierarchy and distinguish supported services from future services. |
| **C5 — [Bolt Food](https://apps.apple.com/ng/app/bolt-food/id1451492388)** · [website](https://bolt.eu/en/food/) | Published address → browse → pay → track flow, pickup, scheduling and merchant performance insights. | Reduce steps for ordinary orders; give merchants actionable order and sales information. |
| **C6 — [DoorDash](https://apps.apple.com/us/app/doordash-food-grocery-more/id719972451)** · [website](https://www.doordash.com/) | Broad shopping categories, order tracking, payment choices and membership claims. Inspected image presents a tracking map with an order summary and Help. | Keep order context and support next to tracking. Subscriptions are a later business decision. |
| **C7 — [Uber Eats](https://apps.apple.com/us/app/uber-eats-food-groceries/id1058959277)** · [website](https://www.ubereats.com/) | Address, delivery/pickup, scheduling and tracking. Image shows compact location/search/category controls with large merchant cards. | Store discovery should become visible quickly; keep marketing space smaller after sign-in. |
| **C8 — [Wolt](https://apps.apple.com/gb/app/wolt-delivery-food-and-more/id943905271)** | Listing describes scheduling, support, tracking, multi-venue orders and membership. | Reliable status/support comes before sophisticated multi-store logistics and loyalty. |
| **C9 — [Deliveroo](https://apps.apple.com/gb/app/deliveroo-food-shopping/id1001501844)** | Published food/grocery categories, immediate/scheduled ordering, live tracking and membership. | Use consistent shopping and tracking patterns; treat scheduling as a separate fulfillment capability. |
| **C10 — [Just Eat](https://apps.apple.com/gb/app/just-eat-food-and-shops/id566347057)** | Listing describes restaurants/shops, payment choices and order updates. | Simple category/search/order flows should stay easy to understand. |
| **C11 — [Instacart](https://apps.apple.com/us/app/instacart-groceries-food/id545599256)** | Listing describes grocery lists, reorder, shopper chat, pickup and dietary information. Image shows address/search/categories and item shelves with clear add actions. | Grocery shopping needs quantities, repeat purchases and clear out-of-stock handling, not restaurant assumptions everywhere. |
| **C12 — [Gopuff](https://apps.apple.com/us/app/gopuff-grocery-delivery/id722804810)** | Listing describes owned fulfilment locations, availability, tracking and an AI shopping assistant. | Its fast-delivery and inventory promises depend on a different operating model. Avoid copying those promises or adding AI before the underlying catalogue is dependable. |
| **O1 — [Onfleet](https://onfleet.com/)** | Public site describes dispatch, routing, driver app, status visibility, delay alerts, analytics and proof-of-delivery options including PINs. | Operational queues, accountable handovers and exception handling are part of the product UI. |
| **O2 — [Bringg](https://www.bringg.com/)** | Public site describes centralized planning, routing, driver management and fleet orchestration. | Admin should prioritize delivery exceptions and capacity, with usable filters and ownership. |
| **O3 — [DoorDash for Merchants](https://merchants.doordash.com/en-us)** | Public site emphasizes menu/photos/hours setup, order handling and business insights. | A merchant workspace should be an operational console; catalogue setup should explain what remains incomplete. |

Additional local partner pages reviewed: [Chowdeck vendors](https://chowdeck.com/vendors) and [riders](https://chowdeck.com/riders). Their extracted content was mostly public marketing/navigation; it was insufficient to claim specific partner-dashboard behavior.

Design references: **G1 — [USWDS pagination](https://designsystem.digital.gov/components/pagination/)** and **G2 — [WCAG 2.2 quick reference](https://www.w3.org/WAI/WCAG22/quickref/)**. WCAG AA target-size guidance is not the same as a universal 44px rule; this roadmap recommends roughly 44px primary touch controls as a product comfort target while testing the applicable success criteria.

### Access limits

Direct public-site requests returned 403 for Deliveroo, Just Eat, Instacart, Gopuff, Shipday and the Jumia news page; Uber's merchant page returned 406 and the attempted Wolt explore URL returned 404. Heyfood and FoodCourt websites supplied little text. Accessible official app listings supplied the consumer evidence for those products where available. Jumia and Shipday are not used as substantive benchmarks here. A blocked response is not evidence that a service has closed or lacks a feature. DoorDash's public response included a connection-security message, limiting claims about its complete web experience.

## 3. What UNIVERY already has — retain and refine

The new list must not treat completed work as missing:

- A branded public experience and scroll-driven 3D aircraft, plus skip/reduced-motion/fallback work.
- Authentication, onboarding, campus identity, role application/review boundaries and a separate admin portal.
- Customer delivery-location choice, active-order summary, favourites and order-again behavior.
- Store/product/menu pagination, independent active/history server pagination, filters and sorting from PR #18.
- Store inventory and operating-hour tools, merchant and rider workspaces, dispatch offers, reviews, support-ticket operations, refund-review and payout-ledger foundations.
- Paystack initialize/verify/callback/webhook handlers and guarded paid-order transitions. Their presence does not prove current live-provider readiness.
- A free OSM/Leaflet campus map, reviewed landmark directory, directions/fallback handling and opt-in map rendering in shopping.
- Light/dark/system modes, semantic-token aliases, original sharing card, prepared lime-U favicon/install icons and selected image lifecycle work.

Existing customer screenshots still show substantial space above the first store on a small phone, especially with an active order. That is a hierarchy/compression opportunity, not a reason to remove order information or rebuild the app.

## 4. Evidence-backed findings specific to UNIVERY

1. **Merchant figures can be based on a truncated history.** `src/partner-workspaces.js` loads at most 60 merchant orders; `merchantDashboardMarkup` and `merchantEarnings` derive counts/revenue from loaded orders. A busy day or older completed orders can therefore outgrow the client-side snapshot. Rider assigned-order history is similarly limited to 60. Exact operational/financial figures should come from server aggregates, independent of displayed pages.
2. **Push registration is not completed notification delivery.** `app.js` explicitly says “Device registered · push delivery not active”. Subscription UI exists; a reliable production send/retry/receipt pipeline must be verified or completed before promising push alerts.
3. **Support intake and admin handling exist, but the customer loop needs work.** Customer support submits a ticket and displays acknowledgement. A persistent customer-facing case list with responses/status is not evident in the reviewed customer UI. The support drawer also derives its displayed order context from the preview-oriented `data.orders`; live-order context should be resolved explicitly.
4. **Catalogue eligibility is coarse.** `src/services/catalog.mjs` fetches approved/open stores by university; selecting an address does not by itself establish delivery eligibility for every displayed store. Checkout already obtains a delivery quote. Improve early coverage feedback without weakening that final check.
5. **Closed stores disappear from the main query.** The catalogue uses `is_open=true`. A useful future discovery state would show approved closed stores with hours/next opening and ordering disabled, while retaining strict checkout protection.
6. **Tracking already rejects stale location data on updates.** `src/services/map.mjs` checks location age against two minutes and hides invalid markers. Retain that safeguard; add an explicit “last updated” UI and test silent disconnections and timer-based expiry rather than claiming stale-data handling is wholly missing.
7. **Admin data views need a volume strategy.** A shared admin read helper defaults to 1,000 rows. Partner history and several admin tables should gain backend pagination/search and server totals so growth does not silently truncate information.
8. **The design layer has accumulated overrides.** The dashboard change needed scoped corrections to legacy mobile card rules. Consolidating components and responsive rules will improve consistency and reduce future regressions.

Stable code reference: [merged main revision](https://github.com/williamsjaspermillionaire-commits/univery/tree/914e873cc9b722f946d6accac4123c6ace9a027f). Relevant files: `app.js`, `src/customer-dashboard.css`, `src/services/catalog.mjs`, `src/services/customer-commerce.mjs`, `src/partner-workspaces.js`, `src/admin-access.js`, `src/services/map.mjs`, and `api/paystack/*`.

## 5. Prioritized change list

**P0:** protect trust and operational accuracy before expanding a public launch. **P1:** next product-quality release. **P2:** later capabilities after operational evidence. Effort is relative: S = localized; M = several components/services; L = cross-role/backend work. These are estimates, not delivery dates. Every item below is proposed, not claimed implemented by this report.

### P0 — trust and operational correctness

| ID | Change | Acceptance criteria | Effort / dependency |
| --- | --- | --- | --- |
| 01 | **Replace snapshot-derived business totals with server aggregates.** Separate summaries from paged merchant/rider history. | A fixture with 75 relevant orders reports all 75 correctly; pages remain bounded; date range/campus/timezone are explicit; gross, commission, net and verified payout remain distinct. | L · authenticated aggregate endpoints and permission tests; findings 1/7, O1/O3 |
| 02 | **Complete and verify notification delivery.** Show truthful registration, permission and delivery-health states. | Acceptance, rejection, rider assignment, arrival and important payment changes create the intended event once; retry is bounded; failed delivery is observable; no unsupported “enabled” claim. | L · authorized push/provider configuration and event pipeline; finding 2, C1/C4/C5 |
| 03 | **Expose payment recovery and reconciliation.** Preserve existing verification and idempotency controls. | Abandoned checkout, delayed webhook, duplicate callback, timeout and paid-but-not-updated cases recover without double charging or premature fulfillment; admin sees unmatched/failed events and a safe retry path. | L · provider sandbox and webhook access; existing Paystack handlers |
| 04 | **Close the support/refund loop.** Persistent cases, status, replies and resolution linked to the right live order. | Customer can reopen a submitted case and see its status; merchant/rider references are correct; “requested”, “approved” and “money returned” are distinct; evidence access is role-limited. | L · extend current support/refund services rather than replace them; finding 3, C4/C8/O1 |
| 05 | **Make tracking uncertainty and failed handovers explicit.** | Last update time, GPS permission loss and disconnection are understandable; stale markers expire even after silence; travel time is not presented as a guaranteed total ETA; failed handover has a supported recovery path; existing PIN guards remain. | M/L · realtime/connectivity tests; finding 6, C6/C7/O1 |

### P1 — customer shopping and V3.0 craftsmanship

| ID | Change | Acceptance criteria | Effort / dependency |
| --- | --- | --- | --- |
| 06 | **Compress the signed-in mobile header.** Smaller welcome, compact shortcuts/category strip and active-order card. | At 390×844, with a saved address and one active order, categories and the start of a real store card appear without excessive introductory scrolling; no navigation/content overlap. | M · existing screenshots, C1/C7/C11, V3 front-loading |
| 07 | **Give delivery location a campus-specific flow.** Hostel/building/gate, room, landmark and instructions; pin confirmation with a manual recovery path. | User understands where to meet the rider; permission denial is recoverable; quoted coverage is verified before an order can proceed. Manual entry must still pass server location/coverage validation. | M · existing address/quote APIs; C4/C5/C7 |
| 08 | **Show early eligibility and fee feedback.** | Selected-location coverage is shown for stores when authoritative data is available; unknown states say so; selecting/changing a pin invalidates old results; checkout rechecks everything. | L · batched coverage/quote design; finding 4 |
| 09 | **Standardize useful store cards.** Real cover/logo, short category, open/closed state, fee basis and truthful ratings/counts where supported. | Consistent card heights, text truncation and failed-image behavior; missing data does not become invented stars, “popular” rankings or delivery times. | M · merchant imagery and rating aggregates; C1/C4/C7, V3 |
| 10 | **Improve product/menu details.** Clear portion, ingredients, notes and availability; define optional modifier groups before building them. | Required choices and their prices are validated on the server and included in the order snapshot; accessibility labels and sold-out states are complete; merchant-supplied allergen claims are identifiable. | L · catalogue/order schema extension; restaurant and grocery needs differ |
| 11 | **Make search address the task.** Store/item results with clear tabs or sections, recent searches and relevant empty states; deliberate diet/category/price filters. | Changing a filter resets relevant pages; counts reflect the filtered result; back navigation restores query/page/scroll; unsupported dietary data is not inferred. | M · C1/C4/C11/G1 |
| 12 | **Add a persistent but unobtrusive bag summary.** | Item count and total basis remain accessible while browsing; each store's bag/fees are distinct; switching stores explains separate checkout; bottom navigation, keyboard and safe areas remain clear. | M · existing multiple-cart model |
| 13 | **Make checkout one clear review screen.** Location → items → itemized charges → supported payment → confirmation. | Subtotal, delivery, service fee, VAT and final total agree with the server quote; expired/changed quotes require acknowledgement; repeated taps cannot duplicate checkout. | M · retain existing tests and safeguards |
| 14 | **Design distinct loading, empty, error and offline states.** Extend image lifecycle/reserved geometry to catalogue cards. | Context-specific skeletons keep layout stable; retry retains inputs; no result, closed stores and network failure look different; offline UI never pretends to place an order. | M · V3 BlurHash/CLS/microcopy |
| 15 | **Make tracking an order workspace.** Status/next action first, then ETA uncertainty, map, items, contact and help. | Unpaid, preparing, ready, assigned, in-transit, confirmation, complete, cancelled and rejected each have an understandable state; contact/help stay tied to the order. | M · existing status presentation, C6/C8/O1 |
| 16 | **Show approved closed stores deliberately.** | Users can read hours and see why checkout is unavailable; closed stores never accept an order; actual next-open information is derived from validated hours. | M · change catalogue read behavior safely; finding 5 |
| 17 | **Consolidate the visual system.** One card, button, field, badge, modal, table and pagination family across roles. | Semantic tokens cover new work; Manrope hierarchy/spacing/radii are consistent; old competing mobile overrides are removed with regression coverage; contrast and focus pass in light/dark/system. | L · V3 semantic architecture, G2 |
| 18 | **Strengthen accessibility and input handling.** | Keyboard and screen-reader flows cover shopping and dialogs; focus returns to triggers; status announcements are useful; 200% zoom/320px reflow works; primary touch controls are comfortably sized. | M · G1/G2; automated checks plus manual assistive-tech review |

### P1 — merchant, rider, ambassador and admin workflows

| ID | Change | Acceptance criteria | Effort / dependency |
| --- | --- | --- | --- |
| 19 | **Merchant order board with explicit work states.** Incoming → accepted/preparing → ready → completed; visible age and next action. | Action requires paid/eligible state, server transitions remain authoritative, simultaneous updates are handled and the board never relies only on color or sound. | M/L · existing partner RPCs; O3/C5 |
| 20 | **Merchant setup and stock controls.** Completion checklist, photo quality guidance, hours, prep time and visible stock reservations. | Merchant can see why a store/item is unpublished; stock cannot become negative; last-item race is tested; editing setup does not bypass approval. | M/L · existing inventory/application tools |
| 21 | **Rider offer and active-delivery workspace.** Clear pickup/drop-off, distance basis, expiry, displayed gross fee, next action and safety/help access. | Expired offers cannot be accepted; refresh cannot duplicate assignment; GPS off/online states remain distinct; proof/PIN process works with explicit retries. | M/L · existing dispatch offers; O1 and published rider workflows |
| 22 | **Backend pagination/search across partner and admin lists.** | More than 60 partner orders and 1,000 admin rows remain reachable; filters/search happen before paging; counts and summaries are independent of current-page rows. | L · finding 7; G1 |
| 23 | **Admin exception-first operations view.** Separate queues for delayed acceptance, unassigned paid orders, payment mismatch, failed handover and open cases. | Each exception shows age, accountable owner and next authorized action; thresholds are configurable; routine actions retain audit logs. | L · O1/O2 and current admin foundations |
| 24 | **Search people/orders by understandable identifiers.** | Staff can locate an order by short reference and permitted customer/store fields; forms use authorized pickers rather than making staff paste UUIDs; exports honor filters and permissions. | M · existing admin support/finance inputs |
| 25 | **Make partner finances and ambassador rewards auditable.** | Pending, eligible, approved and paid are distinct; line items explain commission/reward rules; reversals/cancellations are visible; ledger records are not presented as proof of a completed bank transfer. | M/L · preserve current payout/referral safeguards |

### P2 — capabilities to add only after the core is reliable

| ID | Change | Acceptance criteria | Effort / dependency |
| --- | --- | --- | --- |
| 26 | **Scheduled delivery and customer pickup.** | Capacity, opening hours, cutoff, pickup instructions, cancellation rules and payment timing are defined and tested before displaying selectable slots. | L · C1/C2/C5/C7/C9 |
| 27 | **Grocery substitutions and partial unavailability.** | Customer chooses acceptable substitutions; price changes require the right approval; inventory/order/payment snapshots reconcile; support can explain the final amount. | L · grocery operating model; C11 |
| 28 | **Offers and loyalty.** | Budget, eligibility, expiry, refund effects and abuse controls exist; savings shown are real; unpaid/cancelled orders do not create unsupported rewards. | L · C1/C2/C4/C6/C8; business rules first |
| 29 | **Controlled discovery ranking and verified reviews.** | Start with transparent useful sort/filter options; show review counts and eligibility; measure repeat orders without fabricating personalization or popularity. | M/L · current verified-review foundation |
| 30 | **Courier batching or multi-store combined delivery.** | Capacity, custody, fees, ETA impact and independent cancellations are modeled; no single-delivery promise is added to existing separate-store checkout without that support. | L · C3/C8/O1/O2 |
| 31 | **Onboarding/install and native-app refinement.** | PWA prompts appear at an appropriate moment; verify interrupted sessions, low connectivity, deep links and notification permissions. Existing mobile source needs its own device/store-readiness audit. | M/L · no native certification assumed |
| 32 | **Performance, maintainability and product measurement.** | Establish real low/mid-range Android and network baselines; measure LCP/INP/CLS, browse→bag→paid→completed conversion, merchant acknowledgement, late orders, support response and retention. Record definitions and privacy constraints before instrumentation. | M/L · no invented current metrics |
| 33 | **Bring operational documentation up to date.** | Architecture/runbooks reflect the actual Vercel, payment, notification and role flows; each optional integration has an owner, readiness state and failure procedure. | S/M · current code, not stale setup notes |

## 6. Proposed screen hierarchy

**Customer Home:** delivery location and search → compact categories → compact active order if one exists → stores that can serve the location, or honest eligibility-unknown state → relevant items/reorder → optional campus map. The active-order card may move ahead of categories when an action is required, such as payment recovery or delivery confirmation.

**Store:** name/photo/open state and fee basis → category/search controls → menu → persistent bag summary. Product detail includes portion/choices/price before Add. The map stays secondary to ordering.

**Checkout:** delivery pin and instructions → bag by store → server-verified charges → available payment → safe submission → verified confirmation. A redirect alone is not proof of payment.

**Orders:** active/action-required first → reachable history. **Order detail:** current state and next action → realistic estimate/freshness → tracking/contact/help → receipt and support history.

**Merchant:** urgent incoming orders → prep/ready board → stock alerts → accurate server summaries → catalogue/setup. **Rider:** availability/GPS state → dispatch offers → one clear active-delivery workflow → proof/help → earnings ledger.

**Admin:** exceptions and capacity → order/case detail → authorized resolution → history/audit. **Ambassador:** application/campaign eligibility → qualified conversions → pending/approved rewards → verified payout history.

## 7. How CodeByWilliams V3.0 governs the work

- **Front-loading:** shopping and current-order actions appear before decorative content; admin sees exceptions before aggregate vanity figures.
- **Semantic tokens:** use purpose-based surfaces/text/actions/status rather than new page-specific palettes.
- **Affordance and microcopy:** primary action is unambiguous; fees, availability, GPS and payment uncertainty are stated plainly.
- **HiDPI/BlurHash/CLS:** serve right-sized approved imagery, reserve its space and fail gracefully. A blur placeholder is not a replacement for actual merchant photos.
- **Optical alignment:** verify icons, prices, badges and logo at actual device sizes, not only mathematical centering.
- **Purposeful interaction:** movement indicates navigation or state, remains interruptible, and has reduced-motion/low-power alternatives. Avoid continuous effects in operational dashboards.
- **Visual continuity:** public site may be cinematic; customer and partner tools should preserve the brand while keeping tasks compact.

The earlier reference's video-review/global-preference statements are not treated as work performed by this report. No global instructions were edited.

## 8. Recommended implementation order

1. **Trust gate:** 01–05. Verify provider-dependent items in sandbox, with synthetic identities and no real charges. Fix known aggregate limits early.
2. **Customer quality release:** 06–18, beginning with mobile compression, coverage communication, cards, checkout and tracking. Reuse the completed pagination and favourites work.
3. **Operations release:** 19–25. Prioritize store throughput, dispatch exceptions and transparent finances over ornamental charts.
4. **Expansion:** 26–33 based on actual campus demand, operational capacity and measured reliability.

Each release should have before/after captures, production build and regression results, keyboard/mobile/theme checks, a feature-branch PR and preview review. Provider-dependent claims need provider-level evidence. Hardware WebGL claims need a capable device; unit tests do not substitute for it. Merge/deploy only with the user's authorization.

## 9. What to defer or avoid

Do not add every feature advertised by larger platforms. In particular: fake ETA/rating/popularity data; speculative “free delivery”; unsupported pickup or scheduling; AI/voice decorations with no product state; subscriptions before economics and support are ready; combined-store delivery before dispatch supports it; GPS prompts on every visit; automatic payment retries capable of charging twice; or a second redesign that discards working role/payment controls.

The most valuable next change is **a more compact, task-led customer interface backed by accurate availability, notifications and operational figures**. The brand can remain distinctive without making ordering or delivery work harder.
