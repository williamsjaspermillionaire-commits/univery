-- Allow a new email or Google account to verify/sign in before choosing a campus.
-- Onboarding state remains on the user's own profile and can only be changed via RPC.

alter table public.profiles
  alter column university_id drop not null,
  alter column campus_id drop not null,
  add column onboarding_step smallint not null default 1
    check (onboarding_step between 1 and 3),
  add column onboarding_preferences jsonb not null default '[]'::jsonb
    check (jsonb_typeof(onboarding_preferences) = 'array'),
  add column onboarding_completed_at timestamptz,
  add column terms_accepted_at timestamptz,
  add column terms_version text,
  add column privacy_accepted_at timestamptz,
  add column privacy_version text,
  add constraint profiles_onboarding_campus_pair_check
    check ((university_id is null) = (campus_id is null)),
  add constraint profiles_terms_acceptance_pair_check
    check ((terms_accepted_at is null) = (terms_version is null)),
  add constraint profiles_privacy_acceptance_pair_check
    check ((privacy_accepted_at is null) = (privacy_version is null));

update public.profiles
set onboarding_step = 3,
    onboarding_completed_at = coalesce(onboarding_completed_at, created_at)
where university_id is not null and campus_id is not null;

create or replace function private.validate_profile_campus()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.university_id is null and new.campus_id is null then
    return new;
  end if;
  if new.university_id is null or new.campus_id is null then
    raise exception 'A university and campus must be selected together';
  end if;
  if not exists (
    select 1 from public.campuses as c
    join public.universities as u on u.id = c.university_id
    where c.id = new.campus_id and c.university_id = new.university_id
      and c.is_active and u.is_active
  ) then
    raise exception 'The selected university or campus is unavailable';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_profile_campus() from public, anon, authenticated;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_university_id uuid;
  v_campus_id uuid;
  v_full_name text;
  v_has_campus boolean := false;
  v_terms_version text;
  v_privacy_version text;
begin
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(split_part(coalesce(new.email, ''), '@', 1)), ''),
    'Campus member'
  );
  v_full_name := left(v_full_name, 120);
  if length(trim(v_full_name)) < 2 then
    v_full_name := 'Campus member';
  end if;

  -- Keep compatibility with an older signup client, but treat incomplete or
  -- malformed user metadata as an account that still needs onboarding.
  begin
    v_university_id := nullif(new.raw_user_meta_data ->> 'university_id', '')::uuid;
    v_campus_id := nullif(new.raw_user_meta_data ->> 'campus_id', '')::uuid;
  exception when invalid_text_representation then
    v_university_id := null;
    v_campus_id := null;
  end;

  if v_university_id is not null and v_campus_id is not null then
    v_has_campus := exists (
      select 1 from public.campuses as c
      join public.universities as u on u.id = c.university_id
      where c.id = v_campus_id and c.university_id = v_university_id
        and c.is_active and u.is_active
    );
  end if;
  if not v_has_campus then
    v_university_id := null;
    v_campus_id := null;
  end if;

  v_terms_version := case
    when new.raw_user_meta_data ->> 'terms_version' = '2026-11-28' then '2026-11-28'
    else null
  end;
  v_privacy_version := case
    when new.raw_user_meta_data ->> 'privacy_version' = '2026-11-28' then '2026-11-28'
    else null
  end;

  insert into public.profiles (
    id, full_name, university_id, campus_id, onboarding_step,
    onboarding_completed_at, terms_accepted_at, terms_version,
    privacy_accepted_at, privacy_version
  )
  values (
    new.id, v_full_name, v_university_id, v_campus_id,
    case when v_has_campus then 3 else 1 end,
    case when v_has_campus then statement_timestamp() else null end,
    case when v_terms_version is not null then statement_timestamp() else null end,
    v_terms_version,
    case when v_privacy_version is not null then statement_timestamp() else null end,
    v_privacy_version
  );

  -- Never read privileged roles from user-supplied metadata.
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
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_step is null or p_step not between 1 and 3 then
    raise exception 'Invalid onboarding step';
  end if;
  if p_full_name is null or length(trim(p_full_name)) not between 2 and 120 then
    raise exception 'Enter a name between 2 and 120 characters';
  end if;
  if p_preferences is null or jsonb_typeof(p_preferences) <> 'array' then
    raise exception 'Preferences must be a list';
  end if;
  if jsonb_array_length(p_preferences) > 5 or (
    select count(*) <> count(distinct value)
    from jsonb_array_elements_text(p_preferences) as preferences(value)
  ) then
    raise exception 'Choose up to five unique preferences';
  end if;
  if exists (
    select 1 from jsonb_array_elements_text(p_preferences) as preferences(value)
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
  set full_name = trim(p_full_name),
      university_id = v_university_id,
      campus_id = p_campus_id,
      onboarding_step = greatest(v_current_step, p_step),
      onboarding_preferences = p_preferences,
      onboarding_completed_at = case
        when p_step = 3 then statement_timestamp()
        else null
      end,
      terms_accepted_at = case
        when p_step = 3 then statement_timestamp()
        else terms_accepted_at
      end,
      terms_version = case
        when p_step = 3 then '2026-11-28'
        else terms_version
      end,
      privacy_accepted_at = case
        when p_step = 3 then statement_timestamp()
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

drop policy role_applications_submit_self on public.role_applications;
create policy role_applications_submit_self on public.role_applications
for insert to authenticated with check (
  user_id = (select auth.uid())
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
