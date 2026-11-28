-- UNIVERY Phase A: identity, approved roles, universities and campuses.
-- Apply with Supabase CLI only after the intended project has been linked and reviewed.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create type public.univery_role as enum ('customer', 'merchant', 'rider', 'influencer', 'admin');
create type public.role_status as enum ('approved', 'revoked');
create type public.role_application_status as enum ('pending', 'approved', 'rejected');

create table public.universities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 160),
  slug text not null unique check (slug = lower(slug) and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  country_code text not null default 'NG' check (country_code = 'NG'),
  state text,
  city text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.campuses (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 120),
  slug text not null check (slug = lower(slug) and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  timezone text not null default 'Africa/Lagos',
  is_active boolean not null default true,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (university_id, slug),
  unique (id, university_id)
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  phone text check (phone is null or length(phone) between 7 and 32),
  university_id uuid not null references public.universities(id) on delete restrict,
  campus_id uuid not null,
  avatar_path text,
  suspended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_campus_university_fk
    foreign key (campus_id, university_id) references public.campuses(id, university_id) on delete restrict
);

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.univery_role not null,
  status public.role_status not null default 'approved',
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.role_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role public.univery_role not null check (role in ('merchant', 'rider', 'influencer')),
  university_id uuid not null references public.universities(id) on delete restrict,
  campus_id uuid not null,
  status public.role_application_status not null default 'pending',
  applicant_note text check (applicant_note is null or length(applicant_note) <= 1200),
  reviewer_note text check (reviewer_note is null or length(reviewer_note) <= 1200),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint role_applications_campus_university_fk
    foreign key (campus_id, university_id) references public.campuses(id, university_id) on delete restrict,
  constraint role_applications_review_state_check check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status in ('approved', 'rejected') and reviewed_by is not null and reviewed_at is not null)
  )
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (length(action) between 2 and 120),
  entity_type text not null check (length(entity_type) between 2 and 80),
  entity_id text not null,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz not null default now()
);

create index profiles_university_campus_idx on public.profiles (university_id, campus_id);
create index user_roles_role_status_idx on public.user_roles (role, status, user_id);
create unique index role_applications_one_pending_idx
  on public.role_applications (user_id, role) where status = 'pending';
create index role_applications_campus_status_idx
  on public.role_applications (university_id, campus_id, status, created_at desc);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);

create or replace function private.has_approved_role(p_role public.univery_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles as ur
    where ur.user_id = (select auth.uid())
      and ur.role = p_role
      and ur.status = 'approved'
  );
$$;
revoke all on function private.has_approved_role(public.univery_role) from public, anon;
grant execute on function private.has_approved_role(public.univery_role) to authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function private.set_updated_at() from public, anon, authenticated;

create or replace function private.validate_profile_campus()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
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

create trigger universities_set_updated_at before update on public.universities
for each row execute function private.set_updated_at();
create trigger campuses_set_updated_at before update on public.campuses
for each row execute function private.set_updated_at();
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function private.set_updated_at();
create trigger profiles_validate_campus before insert or update of university_id, campus_id on public.profiles
for each row execute function private.validate_profile_campus();
create trigger role_applications_set_updated_at before update on public.role_applications
for each row execute function private.set_updated_at();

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
begin
  v_university_id := nullif(new.raw_user_meta_data ->> 'university_id', '')::uuid;
  v_campus_id := nullif(new.raw_user_meta_data ->> 'campus_id', '')::uuid;
  v_full_name := nullif(trim(new.raw_user_meta_data ->> 'full_name'), '');

  if v_university_id is null or v_campus_id is null or v_full_name is null then
    raise exception 'A name and active campus are required to create a UNIVERY profile';
  end if;

  if not exists (
    select 1 from public.campuses as c
    join public.universities as u on u.id = c.university_id
    where c.id = v_campus_id and c.university_id = v_university_id
      and c.is_active and u.is_active
  ) then
    raise exception 'The selected university or campus is unavailable';
  end if;

  insert into public.profiles (id, full_name, university_id, campus_id)
  values (new.id, v_full_name, v_university_id, v_campus_id);

  -- The trigger intentionally ignores any role in user metadata.
  insert into public.user_roles (user_id, role, status)
  values (new.id, 'customer', 'approved');

  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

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
  if (select auth.uid()) is null or not private.has_approved_role('admin') then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Role applications can only be approved or rejected';
  end if;
  if p_reviewer_note is not null and length(p_reviewer_note) > 1200 then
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
      reviewed_at = statement_timestamp()
  where id = p_application_id;

  if p_decision = 'approved' then
    insert into public.user_roles (user_id, role, status, approved_by, approved_at)
    values (v_application.user_id, v_application.role, 'approved', (select auth.uid()), statement_timestamp())
    on conflict (user_id, role) do update
      set status = 'approved', approved_by = excluded.approved_by, approved_at = excluded.approved_at;
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    (select auth.uid()),
    'role_application.' || p_decision::text,
    'role_application',
    p_application_id::text,
    jsonb_build_object('status', v_application.status, 'role', v_application.role),
    jsonb_build_object('status', p_decision, 'role', v_application.role, 'user_id', v_application.user_id)
  );
end;
$$;
revoke all on function public.review_role_application(uuid, public.role_application_status, text) from public, anon;
grant execute on function public.review_role_application(uuid, public.role_application_status, text) to authenticated;

-- Remove any project-wide default grants before granting the narrow access below.
revoke all on table public.universities, public.campuses, public.profiles,
  public.user_roles, public.role_applications, public.audit_logs
  from public, anon, authenticated;
revoke all on sequence public.audit_logs_id_seq from public, anon, authenticated;

alter table public.universities enable row level security;
alter table public.campuses enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.role_applications enable row level security;
alter table public.audit_logs enable row level security;

create policy universities_active_read on public.universities
for select to anon, authenticated using (is_active);
create policy campuses_active_read on public.campuses
for select to anon, authenticated using (
  is_active and exists (
    select 1 from public.universities as u
    where u.id = campuses.university_id and u.is_active
  )
);

create policy profiles_read_self_or_admin on public.profiles
for select to authenticated using (id = (select auth.uid()) or (select private.has_approved_role('admin')));
create policy profiles_insert_self on public.profiles
for insert to authenticated with check (
  id = (select auth.uid())
  and exists (
    select 1 from public.campuses as c
    join public.universities as u on u.id = c.university_id
    where c.id = profiles.campus_id and c.university_id = profiles.university_id
      and c.is_active and u.is_active
  )
);
create policy profiles_update_self on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy user_roles_read_self_or_admin on public.user_roles
for select to authenticated using (user_id = (select auth.uid()) or (select private.has_approved_role('admin')));

create policy role_applications_read_self_or_admin on public.role_applications
for select to authenticated using (user_id = (select auth.uid()) or (select private.has_approved_role('admin')));
create policy role_applications_submit_self on public.role_applications
for insert to authenticated with check (
  user_id = (select auth.uid())
  and role in ('merchant', 'rider', 'influencer')
  and status = 'pending'
  and exists (
    select 1 from public.profiles as p
    where p.id = (select auth.uid())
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

create policy audit_logs_admin_read on public.audit_logs
for select to authenticated using ((select private.has_approved_role('admin')));

grant select on public.universities, public.campuses to anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, full_name, phone, university_id, campus_id, avatar_path) on public.profiles to authenticated;
-- Campus moves remain unavailable through the user-facing API until an
-- administrator-reviewed campus-change workflow is implemented.
grant update (full_name, phone, avatar_path) on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select on public.role_applications to authenticated;
grant insert (role, university_id, campus_id, applicant_note) on public.role_applications to authenticated;
grant select on public.audit_logs to authenticated;

insert into public.universities (name, slug, state, city)
values ('University of Port Harcourt', 'university-of-port-harcourt', 'Rivers', 'Port Harcourt')
on conflict (slug) do update set name = excluded.name, is_active = true;

insert into public.campuses (university_id, name, slug)
select id, 'Choba', 'choba'
from public.universities
where slug = 'university-of-port-harcourt'
on conflict (university_id, slug) do update set name = excluded.name, is_active = true;

comment on table public.user_roles is 'Approved roles are granted only by the auth trigger for customer or by the protected administrator review RPC.';
comment on table public.role_applications is 'Users can submit applications for merchant, rider or influencer; administrators review through review_role_application.';
