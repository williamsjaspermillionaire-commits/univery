create or replace function public.review_role_application(
  p_application_id uuid,
  p_decision role_application_status,
  p_reviewer_note text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_application public.role_applications%rowtype;
  v_details jsonb;
  v_name text;
  v_type text;
  v_address text;
  v_description text;
  v_slug text;
begin
  if not (private.has_admin_permission('applications') or private.has_admin_permission('influencers')) then
    raise exception 'Role application review permission required' using errcode='42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') then
    raise exception 'Role applications can only be approved or rejected';
  end if;
  if p_reviewer_note is not null and pg_catalog.length(p_reviewer_note)>1200 then
    raise exception 'Reviewer note is too long';
  end if;

  select * into v_application
  from public.role_applications
  where id=p_application_id
  for update;

  if not found or v_application.status<>'pending' then
    raise exception 'Pending role application not found';
  end if;
  if v_application.role='influencer' then
    if not private.has_admin_permission('influencers') then
      raise exception 'Influencer review permission required' using errcode='42501';
    end if;
  elsif not private.has_admin_permission('applications') then
    raise exception 'Role application review permission required' using errcode='42501';
  end if;
  if v_application.user_id=(select auth.uid()) then
    raise exception 'Administrators cannot review their own role applications' using errcode='42501';
  end if;

  if p_decision='approved' then
    if not exists(
      select 1 from public.campuses c
      join public.universities u on u.id=c.university_id
      where c.id=v_application.campus_id
        and c.university_id=v_application.university_id
        and c.is_active and u.is_active
    ) then
      raise exception 'Applicant campus or university is no longer active';
    end if;

    if v_application.role='rider' and not exists(
      select 1 from public.rider_profiles rp
      where rp.user_id=v_application.user_id
        and rp.campus_id=v_application.campus_id
        and rp.status in ('pending_review','rejected')
    ) then
      raise exception 'Rider profile is missing or does not match the application campus';
    end if;

    if v_application.role='merchant' then
      v_details := coalesce(v_application.application_details, '{}'::jsonb);
      v_name := pg_catalog.btrim(coalesce(v_details->>'business_name',''));
      v_address := pg_catalog.btrim(coalesce(v_details->>'address',''));
      v_description := nullif(pg_catalog.btrim(coalesce(v_details->>'description','')),'');
      v_type := case pg_catalog.lower(pg_catalog.btrim(coalesce(v_details->>'business_type','')))
        when 'food' then 'food'
        when 'snacks' then 'food'
        when 'groceries' then 'grocery'
        when 'grocery' then 'grocery'
        when 'drinks' then 'drinks'
        when 'services' then 'services'
        when 'essentials' then 'other'
        else 'other'
      end;

      if pg_catalog.length(v_name)<2 or pg_catalog.length(v_name)>160 then
        raise exception 'Merchant application needs a valid business name';
      end if;
      if pg_catalog.length(v_address)<3 or pg_catalog.length(v_address)>500 then
        raise exception 'Merchant application needs a valid campus pickup address';
      end if;
      if v_description is not null and pg_catalog.length(v_description)>2000 then
        raise exception 'Merchant description is too long';
      end if;

      if exists(
        select 1 from public.merchant_businesses
        where owner_id=v_application.user_id
          and campus_id=v_application.campus_id
          and status <> 'rejected'
      ) then
        raise exception 'This account already has a merchant store on this campus';
      end if;

      v_slug := pg_catalog.trim(both '-' from pg_catalog.regexp_replace(pg_catalog.lower(v_name),'[^a-z0-9]+','-','g'));
      v_slug := pg_catalog.left(coalesce(nullif(v_slug,''),'campus-store'),80)
        || '-' || pg_catalog.substr(pg_catalog.replace(v_application.id::text,'-',''),1,8);

      insert into public.merchant_businesses(
        owner_id,university_id,campus_id,name,slug,description,business_type,
        public_address,status,is_open,delivery_fee_kobo
      ) values (
        v_application.user_id,v_application.university_id,v_application.campus_id,
        v_name,v_slug,v_description,v_type,v_address,'pending_review',false,0
      );
    end if;
  end if;

  update public.role_applications
  set status=p_decision,
      reviewer_note=p_reviewer_note,
      reviewed_by=(select auth.uid()),
      reviewed_at=pg_catalog.statement_timestamp()
  where id=p_application_id;

  if p_decision='approved' then
    insert into public.user_roles(user_id,role,status,approved_by,approved_at)
    values(v_application.user_id,v_application.role,'approved',(select auth.uid()),pg_catalog.statement_timestamp())
    on conflict(user_id,role) do update
      set status='approved',approved_by=excluded.approved_by,approved_at=excluded.approved_at;
  end if;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values(
    (select auth.uid()),
    'role_application.'||p_decision::text,
    'role_application',
    p_application_id::text,
    pg_catalog.jsonb_build_object('status',v_application.status,'role',v_application.role),
    pg_catalog.jsonb_build_object('status',p_decision,'role',v_application.role,'user_id',v_application.user_id)
  );
end;
$function$;

revoke all on function public.review_role_application(uuid,role_application_status,text) from public, anon;
grant execute on function public.review_role_application(uuid,role_application_status,text) to authenticated;
