# Tracking uncertainty and handover recovery

Roadmap 05, local implementation. No production data or schema was changed. This is a 2D Leaflet/browser verification; it does not claim new GPU/WebGL or native/background-location verification.

## What changed

- Order maps use saved store and delivery-snapshot coordinates. They do not geocode private address text or ask for customer GPS to display these pins. Missing pins retain an explicit approximate-area notice; the launch fallback area is Choba. The store pin comes from the current storefront, not an immutable historical pickup snapshot (the later order-workspace task will address that distinction).
- Road directions load separately, with a bounded provider timeout. An unavailable optional route never blocks map mounting, cleanup or rider updates. Road travel time explicitly excludes preparation/waiting and is not presented as guaranteed arrival time.
- A recent rider position requires the assigned identity, valid coordinates/time, active paid delivery, sharing enabled and a connected update channel. Disconnection hides the pin immediately. The pin expires after two minutes even if no further events arrive; visibility restoration rechecks freshness. Last GPS update, device-reported accuracy, missing/offline/stale/invalid states and connection interruption have separate copy. Completed/cancelled/rejected/unpaid orders do not subscribe to rider location.
- Removed the 45-second heartbeat that republished old coordinates with a fresh timestamp. Publication now uses the GPS fix timestamp; old/future/missing fixes are rejected. Permission loss stops the watch, best-effort marks the existing row offline, and explains restarting. Generation/owner checks ignore late watch callbacks after stop/session changes. There is no claim of reliable background GPS; page closure stops the watch and any last shared fix expires normally.
- An active paid handover problem creates a durable high-priority support case (urgent for safety) with safe retry identifiers. It never confirms/cancels delivery, releases PIN guards, changes payment state or promises a refund. Assigned riders and order-owning customers may report; other users are denied. A rider report adds one generic customer inbox update without sharing the rider's case text. The existing support queue owns follow-up and resolution.
- Corrected multi-role support authorization: an approved customer/rider reporting an assigned order uses their actual rider relationship instead of being denied because customer was checked first. No roles are granted; approved-role, active-profile and order/store/assignment checks remain.
- Corrected tracking status/PIN-instruction contrast in both themes and made the help controls readable and touchable.

## Validation

- Full suite: 394 Node tests passed, including nine tracking/GPS payload cases and the handover service contract.
- `node qa/tracking_handover_db_regression.mjs`: isolated PostgreSQL 17 checks passed for assigned multi-role access, owned/foreign/inactive/anonymous accounts, paid/active boundaries, priority, safe retries after order completion, generic notification dedupe and unchanged order/payment state. The dedicated no-network fixture transaction rolls back; no production rows are used. Existing support migrations/functions are included in this fixture.
- `QA_SCREENSHOTS=qa/tracking python qa/tracking_browser.py`: four real Chromium tests. 390/dark and 1440/light exercise saved pin coordinates, no added customer GPS requests, no provider requirement, disconnect/reconnect, silent timed expiry, new fix recovery, cleanup and computed status/PIN text contrast. Additional cases cover completed-order location privacy, handover reporting without delivery confirmation, and rider silence/permission loss/late callback/logout behavior. The browser clock advances; no real wait for two minutes is needed.
- Street tiles, users, orders, locations and messages are synthetic fixtures. GPS APIs are intercepted. Screenshots label synthetic QA tiles and are component captures. No real location/provider request, payment or external notification was sent.
- Production build, two PWA checks and the existing eight browser workflows passed. See the release tracker for broader deployment gates and the existing bundle-size warning.

## Review/deployment gates

Review/apply `20270102121825_v3_delivery_handover_reports.sql` after the persistent-support migration before enabling reports. No migration has been applied to production. Confirm the deployed rider-location timestamp is not rewritten by a trigger; read-only metadata inspection of the connected project found no such trigger. Verify update/insert/select RLS with dedicated customer/rider accounts and real consenting test devices, including permission revocation, mobile suspension, flaky connectivity and PWA update behavior. Old already-open client versions may retain their earlier heartbeat until updated; verify the update flow before release.

FCM and Paystack live/sandbox verification remain separate gates described in the earlier runbooks. A support case is an escalation path, not a new automated redelivery/return/refund policy. Operations must define response/return procedures; no SLA or automatic refund is invented here.
