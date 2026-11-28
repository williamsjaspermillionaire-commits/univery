-- Enforce account suspension in the database and keep signup metadata
-- untrusted. Requires the commerce migration's private account guard.

do $$
begin
  if pg_catalog.to_regprocedure('private.is_current_user_active()') is null then
    raise exception 'Apply the commerce migration before secure_identity_access_controls';
  end if;
end;
$$;

-- Commerce/admin actions require a completed, unsuspended account. Onboarding
-- and own-profile reads use the narrower not-suspended helper below.
create or replace function private.is_current_user_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p.suspended_at is null
      and p.onboarding_completed_at is not null
      and u.email_confirmed_at is not null
    from public.profiles as p
    join auth.users as u on u.id = p.id
    where p.id = (select auth.uid())
  ), false);
$$;
revoke all on function private.is_current_user_active() from public, anon;
grant execute on function private.is_current_user_active() to authenticated;

-- This helper returns no PII. Authenticated users need it for RLS; public and
-- anonymous callers must not be able to invoke it. Onboarding needs access to
-- a user's own profile before completion, but only after email verification.
create or replace function private.is_current_user_not_suspended()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p.suspended_at is null and u.email_confirmed_at is not null
    from public.profiles as p
    join auth.users as u on u.id = p.id
    where p.id = (select auth.uid())
  ), false);
$$;
revoke all on function private.is_current_user_not_suspended() from public, anon;
grant execute on function private.is_current_user_not_suspended() to authenticated;

alter table public.profiles
  add constraint profiles_phone_ng_mobile_check
  check (phone is null or phone ~ '^\+234[789][0-9]{9}$');

create or replace function private.has_approved_role(p_role public.univery_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_current_user_active()) and exists (
    select 1
    from public.user_roles as ur
    where ur.user_id = (select auth.uid())
      and ur.role = p_role
      and ur.status = 'approved'
  );
$$;
revoke all on function private.has_approved_role(public.univery_role) from public, anon;
grant execute on function private.has_approved_role(public.univery_role) to authenticated;

-- Profiles previously completed by the signup trigger without both recorded
-- policy versions must return to the consent step. Preserve identity, campus,
-- and preference data so a user only has to review and accept the policies.
update public.profiles
set onboarding_step = 3,
    onboarding_completed_at = null,
    terms_accepted_at = null,
    terms_version = null,
    privacy_accepted_at = null,
    privacy_version = null
where onboarding_completed_at is not null
  and (
    terms_accepted_at is null or terms_version is null
    or privacy_accepted_at is null or privacy_version is null
  );

-- User-editable Auth metadata may prefill a name, but it cannot select a
-- campus, skip onboarding, or record legal consent.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
begin
  v_full_name := coalesce(
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(pg_catalog.btrim(pg_catalog.split_part(coalesce(new.email, ''), '@', 1)), ''),
    'Campus member'
  );
  v_full_name := pg_catalog.left(v_full_name, 120);
  if pg_catalog.char_length(pg_catalog.btrim(v_full_name)) < 2 then
    v_full_name := 'Campus member';
  end if;

  insert into public.profiles (id, full_name)
  values (new.id, v_full_name);

  -- Only a base customer role is created; no user metadata can grant access.
  insert into public.user_roles (user_id, role, status)
  values (new.id, 'customer', 'approved');

  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create or replace function public.save_onboarding_progress(
  p_step smallint,
  p_full_name text,
  p_campus_id uuid,
  p_preferences jsonb default '[]'::jsonb,
  p_accept_policies boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_university_id uuid;
  v_current_step smallint;
begin
  if v_user_id is null or not private.is_current_user_not_suspended() then
    raise exception 'Active authentication required' using errcode = '42501';
  end if;
  if p_step is null or p_step not between 1 and 3 then
    raise exception 'Invalid onboarding step';
  end if;
  if p_full_name is null or pg_catalog.length(pg_catalog.btrim(p_full_name)) not between 2 and 120 then
    raise exception 'Enter a name between 2 and 120 characters';
  end if;
  if p_preferences is null or pg_catalog.jsonb_typeof(p_preferences) <> 'array' then
    raise exception 'Preferences must be a list';
  end if;
  if pg_catalog.jsonb_array_length(p_preferences) > 5 or (
    select pg_catalog.count(*) <> pg_catalog.count(distinct value)
    from pg_catalog.jsonb_array_elements_text(p_preferences) as preferences(value)
  ) then
    raise exception 'Choose up to five unique preferences';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements_text(p_preferences) as preferences(value)
    where value not in ('food', 'drinks', 'groceries', 'services', 'parcels')
  ) then
    raise exception 'An onboarding preference is invalid';
  end if;

  select c.university_id into v_university_id
  from public.campuses as c
  join public.universities as u on u.id = c.university_id
  where c.id = p_campus_id and c.is_active and u.is_active;
  if v_university_id is null then
    raise exception 'Choose an active campus';
  end if;

  select p.onboarding_step into v_current_step
  from public.profiles as p
  where p.id = v_user_id and p.onboarding_completed_at is null
  for update;
  if not found then
    raise exception 'Onboarding is already complete or the profile is unavailable';
  end if;
  if p_step > v_current_step + 1 then
    raise exception 'Complete the previous onboarding step first';
  end if;
  if p_step = 3 and p_accept_policies is not true then
    raise exception 'Accept the current terms and privacy notice to finish setup';
  end if;

  update public.profiles
  set full_name = pg_catalog.btrim(p_full_name),
      university_id = v_university_id,
      campus_id = p_campus_id,
      onboarding_step = greatest(v_current_step, p_step),
      onboarding_preferences = p_preferences,
      onboarding_completed_at = case
        when p_step = 3 then pg_catalog.statement_timestamp()
        else null
      end,
      terms_accepted_at = case
        when p_step = 3 then pg_catalog.statement_timestamp()
        else terms_accepted_at
      end,
      terms_version = case
        when p_step = 3 then '2026-11-28'
        else terms_version
      end,
      privacy_accepted_at = case
        when p_step = 3 then pg_catalog.statement_timestamp()
        else privacy_accepted_at
      end,
      privacy_version = case
        when p_step = 3 then '2026-11-28'
        else privacy_version
      end
  where id = v_user_id;
end;
$$;
revoke all on function public.save_onboarding_progress(smallint, text, uuid, jsonb, boolean) from public, anon;
grant execute on function public.save_onboarding_progress(smallint, text, uuid, jsonb, boolean) to authenticated;

create or replace function public.review_role_application(
  p_application_id uuid,
  p_decision public.role_application_status,
  p_reviewer_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.role_applications%rowtype;
begin
  if (select auth.uid()) is null
     or not private.is_current_user_active()
     or not private.has_approved_role('admin'::public.univery_role) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Role applications can only be approved or rejected';
  end if;
  if p_reviewer_note is not null and pg_catalog.length(p_reviewer_note) > 1200 then
    raise exception 'Reviewer note is too long';
  end if;

  select * into v_application
  from public.role_applications
  where id = p_application_id
  for update;
  if not found or v_application.status <> 'pending' then
    raise exception 'Pending role application not found';
  end if;
  if v_application.user_id = (select auth.uid()) then
    raise exception 'Administrators cannot review their own role applications' using errcode = '42501';
  end if;

  update public.role_applications
  set status = p_decision,
      reviewer_note = p_reviewer_note,
      reviewed_by = (select auth.uid()),
      reviewed_at = pg_catalog.statement_timestamp()
  where id = p_application_id;

  if p_decision = 'approved' then
    insert into public.user_roles (user_id, role, status, approved_by, approved_at)
    values (v_application.user_id, v_application.role, 'approved', (select auth.uid()), pg_catalog.statement_timestamp())
    on conflict (user_id, role) do update
      set status = 'approved', approved_by = excluded.approved_by, approved_at = excluded.approved_at;
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    (select auth.uid()),
    'role_application.' || p_decision::text,
    'role_application',
    p_application_id::text,
    pg_catalog.jsonb_build_object('status', v_application.status, 'role', v_application.role),
    pg_catalog.jsonb_build_object('status', p_decision, 'role', v_application.role, 'user_id', v_application.user_id)
  );
end;
$$;
revoke all on function public.review_role_application(uuid, public.role_application_status, text) from public, anon;
grant execute on function public.review_role_application(uuid, public.role_application_status, text) to authenticated;

-- Public campus discovery remains available. Identity-table policies allow
-- incomplete but unsuspended users to read and update their own onboarding
-- profile. Admin access and privileged writes require active, completed users.
drop policy if exists profiles_read_self_or_admin on public.profiles;
create policy profiles_read_self_or_admin on public.profiles
for select to authenticated using (
  (
    (select private.is_current_user_not_suspended())
    and id = (select auth.uid())
  )
  or (
    (select private.is_current_user_active())
    and (select private.has_approved_role('admin'::public.univery_role))
  )
);

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
for insert to authenticated with check (
  (select private.is_current_user_not_suspended())
  and id = (select auth.uid())
  and exists (
    select 1 from public.campuses as c
    join public.universities as u on u.id = c.university_id
    where c.id = profiles.campus_id and c.university_id = profiles.university_id
      and c.is_active and u.is_active
  )
);

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
for update to authenticated
using ((select private.is_current_user_not_suspended()) and id = (select auth.uid()))
with check ((select private.is_current_user_not_suspended()) and id = (select auth.uid()));

drop policy if exists user_roles_read_self_or_admin on public.user_roles;
create policy user_roles_read_self_or_admin on public.user_roles
for select to authenticated using (
  (
    (select private.is_current_user_not_suspended())
    and user_id = (select auth.uid())
  )
  or (
    (select private.is_current_user_active())
    and (select private.has_approved_role('admin'::public.univery_role))
  )
);

drop policy if exists role_applications_read_self_or_admin on public.role_applications;
create policy role_applications_read_self_or_admin on public.role_applications
for select to authenticated using (
  (
    (select private.is_current_user_not_suspended())
    and user_id = (select auth.uid())
  )
  or (
    (select private.is_current_user_active())
    and (select private.has_approved_role('admin'::public.univery_role))
  )
);

drop policy if exists role_applications_submit_self on public.role_applications;
create policy role_applications_submit_self on public.role_applications
for insert to authenticated with check (
  (select private.is_current_user_active())
  and user_id = (select auth.uid())
  and role in ('merchant', 'rider', 'influencer')
  and status = 'pending'
  and exists (
    select 1 from public.profiles as p
    where p.id = (select auth.uid())
      and p.onboarding_completed_at is not null
      and p.university_id = role_applications.university_id
      and p.campus_id = role_applications.campus_id
  )
  and exists (
    select 1 from public.campuses as c
    join public.universities as u on u.id = c.university_id
    where c.id = role_applications.campus_id
      and c.university_id = role_applications.university_id
      and c.is_active and u.is_active
  )
  and not exists (
    select 1 from public.user_roles as ur
    where ur.user_id = (select auth.uid())
      and ur.role = role_applications.role
      and ur.status = 'approved'
  )
);

drop policy if exists audit_logs_admin_read on public.audit_logs;
create policy audit_logs_admin_read on public.audit_logs
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('admin'::public.univery_role))
);
