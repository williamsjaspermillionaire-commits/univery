# Supabase Phase A setup

The migration in `migrations/` creates the UNIVERY identity and campus foundation. The `univery-production` project exists, and the Supabase dashboard most recently showed 10 Auth users. The migration has not been applied. Verify the current public schema and existing Auth users before applying it; the signup trigger does not backfill profiles for accounts that predate the migration. The workspace has not yet been linked to this project through the Supabase CLI.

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

The placeholder is a database user ID, not a key. Never run this statement from browser code. After the first operator is established, role applications should be reviewed through `public.review_role_application`; each decision writes an audit record.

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

Run these checks against staging accounts after applying the migration. Do not use real customer accounts for permission tests.
