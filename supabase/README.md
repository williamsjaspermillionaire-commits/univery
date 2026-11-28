# UNIVERY Supabase database

The local Supabase CLI project is linked to the production project `UNIVERY` (`xjdxzwwbltifrzxwvmhj`). Four reviewed migrations are applied and verified in remote migration history: Phase A identity/campus, onboarding/OAuth, merchant catalog/carts/orders, and account security controls. The public schema has 16 RLS-enabled tables. University of Port Harcourt / Choba is seeded. No Auth users, profiles, stores, or orders were created by these migrations.

Use the CLI from the repository root. The pinned CLI dependency and lockfile make `npm exec -- supabase` reproducible:

```powershell
npm exec -- supabase projects list
npm exec -- supabase migration list --remote
npm exec -- supabase db push --remote --dry-run
npm exec -- supabase db push --remote --yes
```

The last command applies all pending migrations to the linked production database. Review the target and each migration before running it. Never use `db reset --remote` on production. Supabase CLI v3 requires `--remote` for hosted database actions.

## First administrator

1. Register a real operator account through the app and verify its email.
2. In the Supabase SQL Editor for the intended project, confirm the account's `auth.users.id`.
3. As the trusted database operator, grant its admin role:

```sql
insert into public.user_roles (user_id, role, status, approved_by)
values ('<verified-auth-user-uuid>'::uuid, 'admin', 'approved', null)
on conflict (user_id, role) do update
set status = 'approved', approved_by = null, approved_at = now();
```

The placeholder is a database user ID, not a key. Never run this statement from browser code. Record the initial privilege grant in `audit_logs` in the same trusted SQL session. After the first operator is established, role applications should be reviewed through `public.review_role_application`; each decision writes an audit record and administrators cannot approve their own applications.

## Staging RLS checks

These account-isolation checks still require a dedicated staging project and separately registered accounts. They have not been run; do not use real customer accounts for permission tests. Static SQL review and live catalog read checks are not substitutes for separate authenticated roles.

- Account A can read and update its own profile; Account B cannot read or update A's profile.
- Both accounts can read active university/campus choices, but neither can modify them through the Data API.
- Each account can read only its own role rows and role applications.
- An account cannot insert or update `user_roles`, including an `admin` role.
- Account A cannot create a role application for Account B or for a campus that differs from A's profile.
- A non-admin call to `review_role_application` fails; an approved admin can review a pending application once, and that decision creates exactly one audit row and the approved role.
- Direct profile campus changes fail for ordinary users, including moves to another active campus. Campus switching must wait for a reviewed workflow.
- Attempts to access inactive campuses or use a mismatched university/campus pair fail.
- Unverified, incomplete-onboarding, or suspended accounts cannot use authenticated commerce or partner RPCs.
- A customer cannot read another customer's addresses, carts, orders, order items, or order events.
- A merchant cannot read another merchant's inventory or orders, and cannot progress an unpaid order.
- An anon caller can read only the active campus choices and approved, open public catalog; it cannot mutate tables or execute privileged RPCs.
- Unpaid orders expire server-side; no browser client can mark an order paid.

Run these checks against separate ordinary accounts after applying the migration. Do not use real customer accounts for permission tests. These account-isolation checks are still required; they were not performed by the preflight query.
