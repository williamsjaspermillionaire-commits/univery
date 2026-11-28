-- UNIVERY campus onboarding and student identity details.
-- This migration was applied to the production Supabase project on 2026-11-28.

alter table public.campuses
  add column if not exists campus_type text not null default 'main'
  check (campus_type in ('main','satellite','city','teaching_hospital','postgraduate','other'));

alter table public.profiles
  add column if not exists affiliation_type text not null default 'student'
    check (affiliation_type in ('student','staff','visitor','other')),
  add column if not exists matric_number text,
  add column if not exists faculty text,
  add column if not exists department text,
  add column if not exists academic_level text;

create unique index if not exists profiles_matric_unique_per_university
  on public.profiles (university_id, lower(matric_number))
  where matric_number is not null and pg_catalog.btrim(matric_number) <> '';

drop function if exists public.save_onboarding_progress(smallint,text,uuid,jsonb,boolean);

create or replace function public.save_onboarding_progress(
  p_step smallint,
  p_full_name text,
  p_campus_id uuid,
  p_preferences jsonb default '[]'::jsonb,
  p_accept_policies boolean default false,
  p_affiliation_type text default 'student',
  p_matric_number text default null,
  p_faculty text default null,
  p_department text default null,
  p_academic_level text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_university_id uuid;
  v_current_step smallint;
  v_affiliation text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_affiliation_type, 'student')));
  v_matric text := nullif(pg_catalog.upper(pg_catalog.btrim(coalesce(p_matric_number, ''))), '');
  v_faculty text := nullif(pg_catalog.btrim(coalesce(p_faculty, '')), '');
  v_department text := nullif(pg_catalog.btrim(coalesce(p_department, '')), '');
  v_level text := nullif(pg_catalog.btrim(coalesce(p_academic_level, '')), '');
begin
  if v_user_id is null or not private.is_current_user_not_suspended() then
    raise exception 'Active authentication required' using errcode = '42501';
  end if;
  if p_step is null or p_step not between 1 and 3 then raise exception 'Invalid onboarding step'; end if;
  if p_full_name is null or pg_catalog.length(pg_catalog.btrim(p_full_name)) not between 2 and 120 then
    raise exception 'Enter a name between 2 and 120 characters';
  end if;
  if p_preferences is null or pg_catalog.jsonb_typeof(p_preferences) <> 'array' then raise exception 'Preferences must be a list'; end if;
  if pg_catalog.jsonb_array_length(p_preferences) > 5 or (
    select pg_catalog.count(*) <> pg_catalog.count(distinct value)
    from pg_catalog.jsonb_array_elements_text(p_preferences) as preferences(value)
  ) then raise exception 'Choose up to five unique preferences'; end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements_text(p_preferences) as preferences(value)
    where value not in ('food','drinks','groceries','services','parcels')) then
    raise exception 'An onboarding preference is invalid';
  end if;
  if v_affiliation not in ('student','staff','visitor','other') then raise exception 'Select your campus affiliation'; end if;
  if length(coalesce(v_faculty,'')) > 120 or length(coalesce(v_department,'')) > 120
     or length(coalesce(v_matric,'')) > 80 or length(coalesce(v_level,'')) > 40 then
    raise exception 'Campus details are too long';
  end if;
  if v_affiliation = 'student' and (v_matric is null or v_faculty is null or v_department is null or v_level is null) then
    raise exception 'Students must enter their matric number, faculty, department and level';
  end if;
  if v_affiliation = 'staff' and v_department is null then raise exception 'Staff should enter their department'; end if;
  select c.university_id into v_university_id
  from public.campuses c join public.universities u on u.id=c.university_id
  where c.id=p_campus_id and c.is_active and u.is_active;
  if v_university_id is null then raise exception 'Choose an active campus'; end if;
  select p.onboarding_step into v_current_step from public.profiles p
  where p.id=v_user_id and p.onboarding_completed_at is null for update;
  if not found then raise exception 'Onboarding is already complete or the profile is unavailable'; end if;
  if p_step > v_current_step + 1 then raise exception 'Complete the previous onboarding step first'; end if;
  if p_step = 3 and p_accept_policies is not true then raise exception 'Accept the current terms and privacy notice to finish setup'; end if;
  update public.profiles
  set full_name=pg_catalog.btrim(p_full_name), university_id=v_university_id, campus_id=p_campus_id,
      affiliation_type=v_affiliation, matric_number=v_matric, faculty=v_faculty, department=v_department,
      academic_level=v_level, onboarding_step=greatest(v_current_step,p_step), onboarding_preferences=p_preferences,
      onboarding_completed_at=case when p_step=3 then pg_catalog.statement_timestamp() else null end,
      terms_accepted_at=case when p_step=3 then pg_catalog.statement_timestamp() else terms_accepted_at end,
      terms_version=case when p_step=3 then '2026-11-28' else terms_version end,
      privacy_accepted_at=case when p_step=3 then pg_catalog.statement_timestamp() else privacy_accepted_at end,
      privacy_version=case when p_step=3 then '2026-11-28' else privacy_version end
  where id=v_user_id;
end;
$function$;

revoke all on function public.save_onboarding_progress(smallint,text,uuid,jsonb,boolean,text,text,text,text,text) from public, anon;
grant execute on function public.save_onboarding_progress(smallint,text,uuid,jsonb,boolean,text,text,text,text,text) to authenticated;

-- Existing profiles missing required campus/student identity details must complete the updated flow.
update public.profiles
set onboarding_step=1, onboarding_completed_at=null
where onboarding_completed_at is not null
  and (
    university_id is null or campus_id is null
    or (affiliation_type='student' and (
      nullif(pg_catalog.btrim(coalesce(matric_number,'')),'') is null
      or nullif(pg_catalog.btrim(coalesce(faculty,'')),'') is null
      or nullif(pg_catalog.btrim(coalesce(department,'')),'') is null
      or nullif(pg_catalog.btrim(coalesce(academic_level,'')),'') is null
    ))
    or (affiliation_type='staff' and nullif(pg_catalog.btrim(coalesce(department,'')),'') is null)
    or terms_version is distinct from '2026-11-28'
    or privacy_version is distinct from '2026-11-28'
  );
