# Persistent support cases

Roadmap 04, local implementation. No production DDL or user-data write was performed. The existing refund request/review safeguards remain unchanged; support messages do not initiate refunds or change payment/delivery proof.

## User flows

- Help & support shows the account's durable case history, status filters and ten-case pages. Cases remain available after reload. An order-specific request uses the live order, not preview data.
- Case creation and follow-up replies carry explicit idempotency identifiers. A lost acknowledgement can be retried without duplicating a case, message, audit event or reply notification. Drafts survive app rerenders and retryable failures in the current page session; they are not stored as persistent plaintext drafts across browser restarts.
- A thread shows the original request, public replies, status and linked order reference, with a path to Orders/refund updates. A follow-up reopens waiting/resolved/closed cases. Earlier replies use a stable timestamp/UUID cursor, twenty at a time.
- Support staff open Conversation / reply in a native keyboard-accessible dialog. Public replies and internal notes have explicit visibility labels. Existing internal resolution fields and internal messages are never automatically published to requesters. Existing attachment paths are preserved but are not fetched or exposed by these endpoints.
- Merchants/riders retain their existing role-validated priority submission flow and can view their own case history. Customer creation reuses the existing approved-role and order-ownership validation through a duplicate-safe wrapper.
- Public replies/status transitions add generic durable inbox updates. Activity can open the linked case. External push delivery remains subject to roadmap 02's deployment/consent/provider gates; no external notification was sent during QA.

## Database contract

Review `20270102115717_v3_persistent_support_cases.sql` before deployment. The connected project already had `support_ticket_messages` without a repository migration or client grants; the migration preserves it with `CREATE TABLE IF NOT EXISTS`, adds nullable request IDs/indexes, enables RLS, and exposes only guarded RPCs. Existing records are not deleted or backfilled. Direct authenticated message-table writes/reads are denied.

New security-definer RPCs use an empty search path and explicit active caller, case ownership/support permission and payload checks. Requesters cannot post internal notes, query another user's case, forge authorship/identity, or read staff resolution/assignment details. Case creation delegates to `submit_support_ticket`, preserving its customer/store/rider ownership checks. Public message/status notifications contain no issue text, contact details or internal notes. Audit events record message ID and visibility, not message content.

A duplicate identifier with different content is rejected. Editing a failed draft creates a new identifier; retrying the unchanged draft keeps it. Existing partner submission behavior is retained and does not gain creation idempotency in this increment.

## Validation

- 384 Node tests passed, including six behavioral service cases for bounds, request identifiers, visibility, malformed response privacy and sanitized transport failures.
- `node qa/support_cases_db_regression.mjs`: isolated PostgreSQL 17 fixture passed for real existing submission-function reuse, 25-case pagination, 25-message cursor boundaries, owner/foreign/inactive/anonymous/support access, internal-note isolation, duplicate-safe creation/replies, reopening, audits and generic notifications. Fixture transaction rolled back in the dedicated no-network container. This is not a replay of the full historical schema.
- `QA_SCREENSHOTS=qa/support-cases python qa/support_cases_browser.py`: 390/dark and 1440/light customer flows with lost create/reply acknowledgement, draft retention, same-ID retries, reload persistence, inbox links, safe markup and viewport bounds; staff public/internal visibility and native-dialog Escape handling. Synthetic accounts/APIs only. Screenshots are alongside this file.
- Existing eight browser workflows, production Vite build and two PWA checks passed. Browser inspection caught/fixed whole-drawer scrolling and unreadable legacy support form labels/inputs in dark mode. No hardware-GPU or real sender verification is claimed.

## Reviewed release checks

Apply the migration before enabling UI against a preview database. Test dedicated customer, merchant, rider, support and non-support accounts against the deployed RLS/functions. Confirm public/internal separation and that no historic internal notes become visible. Verify generic inbox updates without real customer test writes. Confirm links into Orders/refunds and unchanged provider/refund audit requirements. Real operational SLA, escalation ownership and refund policy are business decisions; this increment makes no response-time or refund guarantee.
