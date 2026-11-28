# Supabase Phase A

The local Supabase CLI project is linked to the production project `UNIVERY` (`xjdxzwwbltifrzxwvmhj`). The production database was checked read-only before activation: it had no public application tables and zero Auth users. The dashboard's estimated user count differed from that exact query, so verify the Auth user count again if the dashboard shows existing accounts before a future schema change. The Phase A migration creates the identity and campus foundation and seeds University of Port Harcourt / Choba. The migration remains pending: the Supabase CLI requires explicit user consent before applying production changes.

Use the CLI from the repository root. The pinned CLI dependency and lockfile make `npx supabase` reproducible:

```powershell
$env:SUPABASE_TELEMETRY_DISABLED = '1'
npx supabase projects list
npx supabase link xjdxzwwbltifrzxwvmhj
npx supabase migration list --remote
npx supabase db push --dry-run --remote
npx supabase db push --remote
```

The last command changes the linked production database. Review its target and migration list before confirming. Never use `db reset --remote` on production. Supabase CLI v3 requires `--remote` for hosted database actions.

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

These checks require a staging project and two separately registered accounts. They have not been run from this workspace because no Supabase project reference, credentials, or database connection is configured.

- Account A can read and update its own profile; Account B cannot read or update A's profile.
- Both accounts can read active university/campus choices, but neither can modify them through the Data API.
- Each account can read only its own role rows and role applications.
- An account cannot insert or update `user_roles`, including an `admin` role.
- Account A cannot create a role application for Account B or for a campus that differs from A's profile.
- A non-admin call to `review_role_application` fails; an approved admin can review a pending application once, and that decision creates exactly one audit row and the approved role.
- Direct profile campus changes fail for ordinary users, including moves to another active campus. Campus switching must wait for a reviewed workflow.
- Attempts to access inactive campuses or use a mismatched university/campus pair fail.

Run these checks against separate ordinary accounts after applying the migration. Do not use real customer accounts for permission tests. These account-isolation checks are still required; they were not performed by the preflight query.
