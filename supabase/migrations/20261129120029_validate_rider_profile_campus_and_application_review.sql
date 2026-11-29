drop policy rider_profiles_self_insert on public.rider_profiles;
drop policy rider_profiles_self_update on public.rider_profiles;

create policy rider_profiles_self_insert
on public.rider_profiles
for insert
to authenticated
with check (
  user_id=(select auth.uid())
  and status='pending_review'
  and exists(
    select 1 from public.profiles p
    join public.campuses c on c.id=p.campus_id and c.university_id=p.university_id and c.is_active
    join public.universities u on u.id=c.university_id and u.is_active
    where p.id=(select auth.uid()) and p.campus_id=rider_profiles.campus_id
  )
);

create policy rider_profiles_self_update
on public.rider_profiles
for update
to authenticated
using (
  user_id=(select auth.uid())
  and status in ('pending_review','rejected')
)
with check (
  user_id=(select auth.uid())
  and status in ('pending_review','rejected')
  and exists(
    select 1 from public.profiles p
    join public.campuses c on c.id=p.campus_id and c.university_id=p.university_id and c.is_active
    join public.universities u on u.id=c.university_id and u.is_active
    where p.id=(select auth.uid()) and p.campus_id=rider_profiles.campus_id
  )
);

create or replace function private.sync_rider_profile_approval()
returns trigger language plpgsql security definer set search_path to 'pg_catalog','public','private'
as $function$
begin
  if new.role='rider'::public.univery_role and new.status='approved' then
    update public.rider_profiles rp
    set status='approved',campus_id=p.campus_id,updated_at=pg_catalog.statement_timestamp()
    from public.profiles p
    join public.campuses c on c.id=p.campus_id and c.university_id=p.university_id and c.is_active
    join public.universities u on u.id=c.university_id and u.is_active
    where rp.user_id=new.user_id
      and p.id=new.user_id
      and rp.status in ('pending_review','rejected');
  end if;
  return new;
end;
$function$;

create or replace function public.review_role_application(
  p_application_id uuid,
  p_decision public.role_application_status,
  p_reviewer_note text default null
)
returns void language plpgsql security definer set search_path to ''
as $function$
declare
  v_application public.role_applications%rowtype;
begin
  if not (private.has_admin_permission('applications') or private.has_admin_permission('influencers')) then
    raise exception 'Role application review permission required' using errcode='42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') then raise exception 'Role applications can only be approved or rejected'; end if;
  if p_reviewer_note is not null and pg_catalog.length(p_reviewer_note)>1200 then raise exception 'Reviewer note is too long'; end if;
  select * into v_application from public.role_applications where id=p_application_id for update;
  if not found or v_application.status<>'pending' then raise exception 'Pending role application not found'; end if;
  if v_application.role='influencer' then
    if not private.has_admin_permission('influencers') then raise exception 'Influencer review permission required' using errcode='42501'; end if;
  elsif not private.has_admin_permission('applications') then
    raise exception 'Role application review permission required' using errcode='42501';
  end if;
  if v_application.user_id=(select auth.uid()) then raise exception 'Administrators cannot review their own role applications' using errcode='42501'; end if;

  if p_decision='approved' then
    if not exists(select 1 from public.campuses c join public.universities u on u.id=c.university_id
      where c.id=v_application.campus_id and c.university_id=v_application.university_id and c.is_active and u.is_active) then
      raise exception 'Applicant campus or university is no longer active';
    end if;
    if v_application.role='rider' and not exists(select 1 from public.rider_profiles rp
      where rp.user_id=v_application.user_id and rp.campus_id=v_application.campus_id and rp.status in ('pending_review','rejected')) then
      raise exception 'Rider profile is missing or does not match the application campus';
    end if;
  end if;

  update public.role_applications
  set status=p_decision,reviewer_note=p_reviewer_note,reviewed_by=(select auth.uid()),reviewed_at=pg_catalog.statement_timestamp()
  where id=p_application_id;
  if p_decision='approved' then
    insert into public.user_roles(user_id,role,status,approved_by,approved_at)
    values(v_application.user_id,v_application.role,'approved',(select auth.uid()),pg_catalog.statement_timestamp())
    on conflict(user_id,role) do update set status='approved',approved_by=excluded.approved_by,approved_at=excluded.approved_at;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'role_application.'||p_decision::text,'role_application',p_application_id::text,
    pg_catalog.jsonb_build_object('status',v_application.status,'role',v_application.role),
    pg_catalog.jsonb_build_object('status',p_decision,'role',v_application.role,'user_id',v_application.user_id));
end;
$function$;
