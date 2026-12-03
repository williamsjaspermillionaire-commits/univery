-- Merchant applications and public storefronts retain the schedule and images
-- that operations approved. Image uploads remain signed and owner-scoped.

create or replace function private.is_valid_merchant_operating_hours(p_hours jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_day text;
  v_entry jsonb;
  v_closed boolean;
  v_has_open_day boolean := false;
begin
  if p_hours is null or pg_catalog.jsonb_typeof(p_hours) <> 'object' then
    return false;
  end if;
  if (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(p_hours)) <> 7
    or not (p_hours ?& array['monday','tuesday','wednesday','thursday','friday','saturday','sunday']) then
    return false;
  end if;

  foreach v_day in array array['monday','tuesday','wednesday','thursday','friday','saturday','sunday'] loop
    v_entry := p_hours -> v_day;
    if pg_catalog.jsonb_typeof(v_entry) <> 'object' then
      return false;
    end if;
    if (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(v_entry)) <> 3
      or not (v_entry ?& array['closed','open','close'])
      or pg_catalog.jsonb_typeof(v_entry -> 'closed') <> 'boolean' then
      return false;
    end if;

    v_closed := (v_entry ->> 'closed')::boolean;
    if v_closed then
      if pg_catalog.jsonb_typeof(v_entry -> 'open') <> 'null'
        or pg_catalog.jsonb_typeof(v_entry -> 'close') <> 'null' then
        return false;
      end if;
    else
      if pg_catalog.jsonb_typeof(v_entry -> 'open') <> 'string'
        or pg_catalog.jsonb_typeof(v_entry -> 'close') <> 'string'
        or (v_entry ->> 'open') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        or (v_entry ->> 'close') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        or (v_entry ->> 'open') >= (v_entry ->> 'close') then
        return false;
      end if;
      v_has_open_day := true;
    end if;
  end loop;

  return v_has_open_day;
end;
$$;

create or replace function private.is_valid_merchant_image_url(
  p_url text,
  p_owner_id uuid,
  p_business_id uuid default null
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_url is null or (
    p_owner_id is not null
    and pg_catalog.length(p_url) <= 2048
    and pg_catalog.starts_with(p_url, 'https://res.cloudinary.com/')
    and pg_catalog.strpos(p_url, '/image/upload/') > 0
    and p_url !~ '[?#]'
    and (
      p_url ~ (
        '^https://res[.]cloudinary[.]com/[A-Za-z0-9_-]+/image/upload/(v[0-9]+/)?univery/merchant-applications/'
        || p_owner_id::text || '/[0-9A-Fa-f-]{36}/[A-Za-z0-9_-]+([.][A-Za-z0-9]+)?$'
      )
      or (
        p_business_id is not null
        and p_url ~ (
          '^https://res[.]cloudinary[.]com/[A-Za-z0-9_-]+/image/upload/(v[0-9]+/)?univery/merchant-stores/'
          || p_business_id::text || '/[A-Za-z0-9_-]+([.][A-Za-z0-9]+)?$'
        )
      )
    )
  );
$$;

revoke all on function private.is_valid_merchant_operating_hours(jsonb) from public, anon;
revoke all on function private.is_valid_merchant_image_url(text, uuid, uuid) from public, anon;
grant execute on function private.is_valid_merchant_operating_hours(jsonb) to authenticated;
grant execute on function private.is_valid_merchant_image_url(text, uuid, uuid) to authenticated;

alter table public.merchant_businesses
  add column if not exists operating_hours jsonb;
alter table public.merchant_businesses
  add column if not exists latitude double precision;
alter table public.merchant_businesses
  add column if not exists longitude double precision;
alter table public.merchant_businesses
  add column if not exists location_accuracy_m double precision;
alter table public.merchant_businesses
  add column if not exists location_note text;

alter table public.merchant_businesses
  drop constraint if exists merchant_businesses_location_check;
alter table public.merchant_businesses
  add constraint merchant_businesses_location_check
  check (
    (latitude is null and longitude is null and location_accuracy_m is null)
    or (
      latitude is not null
      and longitude is not null
      and latitude between -90 and 90
      and longitude between -180 and 180
      and (location_accuracy_m is null or location_accuracy_m between 0 and 100000)
    )
  );
alter table public.merchant_businesses
  drop constraint if exists merchant_businesses_location_note_check;
alter table public.merchant_businesses
  add constraint merchant_businesses_location_note_check
  check (location_note is null or pg_catalog.length(location_note) <= 500);

alter table public.merchant_businesses
  drop constraint if exists merchant_businesses_operating_hours_check;
alter table public.merchant_businesses
  add constraint merchant_businesses_operating_hours_check
  check (operating_hours is null or private.is_valid_merchant_operating_hours(operating_hours));

alter table public.role_applications
  drop constraint if exists role_applications_merchant_details_check;
alter table public.role_applications
  add constraint role_applications_merchant_details_check
  check (
    role <> 'merchant'::public.univery_role
    or (
      pg_catalog.jsonb_typeof(application_details) = 'object'
      and (
        not (application_details ? 'operating_hours')
        or private.is_valid_merchant_operating_hours(application_details -> 'operating_hours')
      )
      and (
        not (application_details ? 'logo_path')
        or private.is_valid_merchant_image_url(application_details ->> 'logo_path', user_id, null)
      )
      and (
        not (application_details ? 'cover_path')
        or private.is_valid_merchant_image_url(application_details ->> 'cover_path', user_id, null)
      )
      and (
        not (application_details ? 'delivery_fee_kobo')
        or (
          pg_catalog.jsonb_typeof(application_details -> 'delivery_fee_kobo') = 'number'
          and (application_details ->> 'delivery_fee_kobo') ~ '^(0|[1-9][0-9]{0,11}|1000000000000)$'
        )
      )
    )
  );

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
  v_hours jsonb;
  v_logo_path text;
  v_cover_path text;
  v_delivery_fee_kobo bigint := 0;
  v_latitude double precision;
  v_longitude double precision;
  v_accuracy double precision;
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
      v_hours := v_details->'operating_hours';
      v_logo_path := nullif(pg_catalog.btrim(v_details->>'logo_path'),'');
      v_cover_path := nullif(pg_catalog.btrim(v_details->>'cover_path'),'');
      v_latitude := null;
      v_longitude := null;
      v_accuracy := null;

      if pg_catalog.length(v_name)<2 or pg_catalog.length(v_name)>160 then
        raise exception 'Merchant application needs a valid business name';
      end if;
      if pg_catalog.length(v_address)<3 or pg_catalog.length(v_address)>500 then
        raise exception 'Merchant application needs a valid campus pickup address';
      end if;
      if v_description is not null and pg_catalog.length(v_description)>2000 then
        raise exception 'Merchant description is too long';
      end if;
      if v_details ? 'operating_hours' and not private.is_valid_merchant_operating_hours(v_hours) then
        raise exception 'Merchant application needs valid opening hours';
      end if;
      if v_details ? 'delivery_fee_kobo' then
        if pg_catalog.jsonb_typeof(v_details->'delivery_fee_kobo') <> 'number'
          or (v_details->>'delivery_fee_kobo') !~ '^(0|[1-9][0-9]{0,11}|1000000000000)$' then
          raise exception 'Merchant application needs a valid delivery fee';
        end if;
        v_delivery_fee_kobo := (v_details->>'delivery_fee_kobo')::bigint;
      end if;
      if v_details ? 'latitude' or v_details ? 'longitude' then
        if not (v_details ? 'latitude')
          or not (v_details ? 'longitude')
          or (v_details->>'latitude') !~ '^-?[0-9]+([.][0-9]+)?$'
          or (v_details->>'longitude') !~ '^-?[0-9]+([.][0-9]+)?$' then
          raise exception 'Merchant application needs a valid store GPS pin';
        end if;
        v_latitude := (v_details->>'latitude')::double precision;
        v_longitude := (v_details->>'longitude')::double precision;
        if v_latitude not between -90 and 90 or v_longitude not between -180 and 180 then
          raise exception 'Merchant application store GPS pin is outside valid coordinates';
        end if;
        if v_details ? 'location_accuracy' and nullif(v_details->>'location_accuracy','') is not null then
          if (v_details->>'location_accuracy') !~ '^[0-9]+([.][0-9]+)?$' then
            raise exception 'Merchant application GPS accuracy is invalid';
          end if;
          v_accuracy := (v_details->>'location_accuracy')::double precision;
          if v_accuracy not between 0 and 100000 then
            raise exception 'Merchant application GPS accuracy is outside valid range';
          end if;
        end if;
      end if;
      if not private.is_valid_merchant_image_url(v_logo_path,v_application.user_id,null)
        or not private.is_valid_merchant_image_url(v_cover_path,v_application.user_id,null) then
        raise exception 'Merchant images must be uploaded to this applicant’s store folder';
      end if;

      if exists(
        select 1 from public.merchant_businesses
        where owner_id=v_application.user_id
          and campus_id=v_application.campus_id
          and status <> 'rejected'
      ) then
        raise exception 'This account already has a merchant store on this campus';
      end if;

      v_slug := pg_catalog.btrim(pg_catalog.regexp_replace(pg_catalog.lower(v_name),'[^a-z0-9]+','-','g'), '-');
      v_slug := pg_catalog.left(coalesce(nullif(v_slug,''),'campus-store'),80)
        || '-' || pg_catalog.substr(pg_catalog.replace(v_application.id::text,'-',''),1,8);

      insert into public.merchant_businesses(
        owner_id,university_id,campus_id,name,slug,description,business_type,
        public_address,logo_path,cover_path,operating_hours,latitude,longitude,
        location_accuracy_m,status,is_open,delivery_fee_kobo
      ) values (
        v_application.user_id,v_application.university_id,v_application.campus_id,
        v_name,v_slug,v_description,v_type,v_address,v_logo_path,v_cover_path,
        v_hours,v_latitude,v_longitude,v_accuracy,'pending_review',false,v_delivery_fee_kobo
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

create or replace function public.merchant_update_store_profile_extended(
  p_business_id uuid,
  p_name text,
  p_business_type text,
  p_public_address text,
  p_description text,
  p_delivery_fee_kobo bigint,
  p_operating_hours jsonb,
  p_logo_path text,
  p_cover_path text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_before public.merchant_businesses%rowtype;
  v_hours jsonb;
  v_logo_path text;
  v_cover_path text;
begin
  if not private.is_current_user_active() or not private.has_approved_role('merchant'::public.univery_role) then
    raise exception 'Approved merchant access required' using errcode='42501';
  end if;
  if p_business_id is null then raise exception 'Store is required'; end if;
  if p_name is null or pg_catalog.length(pg_catalog.btrim(p_name))<2 or pg_catalog.length(pg_catalog.btrim(p_name))>160 then raise exception 'Store name must be 2–160 characters'; end if;
  if p_business_type not in ('food','grocery','drinks','services','other') then raise exception 'Invalid store type'; end if;
  if p_public_address is not null and pg_catalog.length(p_public_address)>500 then raise exception 'Address is too long'; end if;
  if p_description is not null and pg_catalog.length(p_description)>2000 then raise exception 'Description is too long'; end if;
  if p_delivery_fee_kobo is null or p_delivery_fee_kobo<0 or p_delivery_fee_kobo>1000000000000 then raise exception 'Invalid delivery fee'; end if;

  select * into v_before from public.merchant_businesses
  where id=p_business_id and owner_id=(select auth.uid()) and status in ('pending_review','rejected','approved')
  for update;
  if not found then raise exception 'Store not found or not editable'; end if;

  v_hours := coalesce(p_operating_hours,v_before.operating_hours);
  if v_hours is not null and not private.is_valid_merchant_operating_hours(v_hours) then
    raise exception 'Set valid opening and closing times for at least one day';
  end if;
  v_logo_path := case when p_logo_path is null then v_before.logo_path else nullif(pg_catalog.btrim(p_logo_path),'') end;
  v_cover_path := case when p_cover_path is null then v_before.cover_path else nullif(pg_catalog.btrim(p_cover_path),'') end;
  if not private.is_valid_merchant_image_url(v_logo_path,v_before.owner_id,v_before.id)
    or not private.is_valid_merchant_image_url(v_cover_path,v_before.owner_id,v_before.id) then
    raise exception 'Store images must be uploaded to this merchant’s store folder';
  end if;

  update public.merchant_businesses
  set name=pg_catalog.btrim(p_name),
      business_type=p_business_type,
      public_address=nullif(pg_catalog.btrim(p_public_address),''),
      description=nullif(pg_catalog.btrim(p_description),''),
      delivery_fee_kobo=p_delivery_fee_kobo,
      operating_hours=v_hours,
      logo_path=v_logo_path,
      cover_path=v_cover_path,
      updated_at=pg_catalog.statement_timestamp()
  where id=p_business_id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values(
    (select auth.uid()),
    'merchant.store_profile_updated',
    'merchant_businesses',
    p_business_id::text,
    pg_catalog.jsonb_build_object(
      'name',v_before.name,'business_type',v_before.business_type,
      'public_address',v_before.public_address,'description',v_before.description,
      'delivery_fee_kobo',v_before.delivery_fee_kobo,'operating_hours',v_before.operating_hours,
      'logo_path',v_before.logo_path,'cover_path',v_before.cover_path
    ),
    pg_catalog.jsonb_build_object(
      'name',pg_catalog.btrim(p_name),'business_type',p_business_type,
      'public_address',nullif(pg_catalog.btrim(p_public_address),''),
      'description',nullif(pg_catalog.btrim(p_description),''),
      'delivery_fee_kobo',p_delivery_fee_kobo,'operating_hours',v_hours,
      'logo_path',v_logo_path,'cover_path',v_cover_path
    )
  );
end;
$function$;

revoke all on function public.merchant_update_store_profile_extended(uuid,text,text,text,text,bigint,jsonb,text,text) from public, anon;
grant execute on function public.merchant_update_store_profile_extended(uuid,text,text,text,text,bigint,jsonb,text,text) to authenticated;

create or replace function public.merchant_update_store_location(
  p_business_id uuid,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_m double precision,
  p_location_note text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_before public.merchant_businesses%rowtype;
begin
  if not private.is_current_user_active() or not private.has_approved_role('merchant'::public.univery_role) then
    raise exception 'Approved merchant access required' using errcode='42501';
  end if;
  if p_business_id is null
    or p_latitude is null or p_latitude not between -90 and 90
    or p_longitude is null or p_longitude not between -180 and 180
    or p_accuracy_m is null or p_accuracy_m not between 0 and 100000 then
    raise exception 'Valid store GPS coordinates and accuracy are required';
  end if;
  if p_location_note is not null and pg_catalog.length(pg_catalog.btrim(p_location_note))>500 then
    raise exception 'Store pickup note must be 500 characters or fewer';
  end if;

  select * into v_before from public.merchant_businesses
  where id=p_business_id
    and owner_id=(select auth.uid())
    and status in ('pending_review','rejected','approved')
  for update;
  if not found then raise exception 'Store not found or not editable'; end if;

  update public.merchant_businesses
  set latitude=p_latitude,
      longitude=p_longitude,
      location_accuracy_m=p_accuracy_m,
      location_note=nullif(pg_catalog.btrim(p_location_note),''),
      updated_at=pg_catalog.statement_timestamp()
  where id=p_business_id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values(
    (select auth.uid()),
    'merchant.store_location_updated',
    'merchant_businesses',
    p_business_id::text,
    pg_catalog.jsonb_build_object(
      'latitude',v_before.latitude,'longitude',v_before.longitude,
      'location_accuracy_m',v_before.location_accuracy_m,'location_note',v_before.location_note
    ),
    pg_catalog.jsonb_build_object(
      'latitude',p_latitude,'longitude',p_longitude,
      'location_accuracy_m',p_accuracy_m,'location_note',nullif(pg_catalog.btrim(p_location_note),'')
    )
  );
end;
$function$;

revoke all on function public.merchant_update_store_location(uuid,double precision,double precision,double precision,text) from public, anon;
grant execute on function public.merchant_update_store_location(uuid,double precision,double precision,double precision,text) to authenticated;

create or replace function public.submit_role_application(
  p_role public.univery_role,
  p_application_details jsonb default '{}'::jsonb,
  p_applicant_note text default null
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_university_id uuid;
  v_campus_id uuid;
  v_details jsonb := coalesce(p_application_details,'{}'::jsonb);
  v_application_id uuid;
begin
  if v_user_id is null or not private.is_current_user_active() then
    raise exception 'Active sign-in required' using errcode='42501';
  end if;
  if p_role is null or p_role not in (
    'merchant'::public.univery_role,
    'rider'::public.univery_role,
    'influencer'::public.univery_role
  ) then
    raise exception 'That role cannot be requested';
  end if;
  if pg_catalog.jsonb_typeof(v_details) <> 'object' then
    raise exception 'Application details must be an object';
  end if;
  if p_applicant_note is not null and pg_catalog.length(p_applicant_note)>1200 then
    raise exception 'Application note must be 1,200 characters or fewer';
  end if;
  if private.has_approved_role(p_role) then
    raise exception 'This role is already approved for your account';
  end if;

  select p.university_id,p.campus_id
  into v_university_id,v_campus_id
  from public.profiles p
  join public.campuses c on c.id=p.campus_id and c.university_id=p.university_id
  join public.universities u on u.id=p.university_id
  where p.id=v_user_id
    and p.onboarding_completed_at is not null
    and c.is_active and u.is_active;
  if not found then
    raise exception 'Complete your university and campus profile before applying';
  end if;

  if p_role='merchant'::public.univery_role then
    if pg_catalog.length(pg_catalog.btrim(coalesce(v_details->>'business_name',''))) not between 2 and 160 then
      raise exception 'Enter a business name between 2 and 160 characters';
    end if;
    if pg_catalog.length(pg_catalog.btrim(coalesce(v_details->>'address',''))) not between 3 and 500 then
      raise exception 'Enter a campus pickup address between 3 and 500 characters';
    end if;
    if v_details ? 'description' and pg_catalog.length(coalesce(v_details->>'description',''))>2000 then
      raise exception 'Business description must be 2,000 characters or fewer';
    end if;
    if v_details ? 'operating_hours'
      and not private.is_valid_merchant_operating_hours(v_details->'operating_hours') then
      raise exception 'Set valid opening hours for at least one day';
    end if;
    if v_details ? 'delivery_fee_kobo' and (
      pg_catalog.jsonb_typeof(v_details->'delivery_fee_kobo') <> 'number'
      or (v_details->>'delivery_fee_kobo') !~ '^(0|[1-9][0-9]{0,11}|1000000000000)$'
    ) then
      raise exception 'Enter a valid delivery fee';
    end if;
    if not private.is_valid_merchant_image_url(v_details->>'logo_path',v_user_id,null)
      or not private.is_valid_merchant_image_url(v_details->>'cover_path',v_user_id,null) then
      raise exception 'Store images must be uploaded to your secure application folder';
    end if;
    if v_details ? 'latitude' or v_details ? 'longitude' then
      if not (v_details ? 'latitude')
        or not (v_details ? 'longitude')
        or (v_details->>'latitude') !~ '^-?[0-9]+([.][0-9]+)?$'
        or (v_details->>'longitude') !~ '^-?[0-9]+([.][0-9]+)?$'
        or (v_details->>'latitude')::double precision not between -90 and 90
        or (v_details->>'longitude')::double precision not between -180 and 180 then
        raise exception 'Capture a valid GPS pin for your store';
      end if;
      if v_details ? 'location_accuracy'
        and nullif(v_details->>'location_accuracy','') is not null
        and (
          (v_details->>'location_accuracy') !~ '^[0-9]+([.][0-9]+)?$'
          or (v_details->>'location_accuracy')::double precision not between 0 and 100000
        ) then
        raise exception 'Store GPS accuracy is outside valid range';
      end if;
    end if;
  end if;

  if exists(
    select 1 from public.role_applications
    where user_id=v_user_id and role=p_role and status='pending'
  ) then
    raise exception 'A role application is already under review';
  end if;

  insert into public.role_applications(
    user_id,role,university_id,campus_id,application_details,applicant_note
  ) values (
    v_user_id,p_role,v_university_id,v_campus_id,v_details,nullif(pg_catalog.btrim(p_applicant_note),'')
  )
  returning id into v_application_id;

  return v_application_id;
end;
$function$;

revoke all on function public.submit_role_application(public.univery_role,jsonb,text) from public, anon;
grant execute on function public.submit_role_application(public.univery_role,jsonb,text) to authenticated;
