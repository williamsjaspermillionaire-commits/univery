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
  if not private.is_current_user_active()
    or not private.has_approved_role('merchant'::public.univery_role) then
    raise exception 'Approved merchant access required' using errcode = '42501';
  end if;
  if p_business_id is null then raise exception 'Store is required'; end if;
  if p_name is null or pg_catalog.length(pg_catalog.btrim(p_name)) < 2
    or pg_catalog.length(pg_catalog.btrim(p_name)) > 160 then
    raise exception 'Store name must be 2-160 characters';
  end if;
  if p_business_type not in ('food', 'grocery', 'drinks', 'services', 'other') then
    raise exception 'Invalid store type';
  end if;
  if p_public_address is not null and pg_catalog.length(p_public_address) > 500 then
    raise exception 'Address is too long';
  end if;
  if p_description is not null and pg_catalog.length(p_description) > 2000 then
    raise exception 'Description is too long';
  end if;
  if p_delivery_fee_kobo is null or p_delivery_fee_kobo < 0
    or p_delivery_fee_kobo > 1000000000000 then
    raise exception 'Invalid delivery fee';
  end if;

  select * into v_before
  from public.merchant_businesses
  where id = p_business_id
    and owner_id = (select auth.uid())
    and status in ('pending_review', 'rejected', 'approved')
  for update;
  if not found then raise exception 'Store not found or not editable'; end if;

  v_hours := coalesce(p_operating_hours, v_before.operating_hours);
  if v_hours is not null and not private.is_valid_merchant_operating_hours(v_hours) then
    raise exception 'Set valid opening and closing times for at least one day';
  end if;
  v_logo_path := case when p_logo_path is null then v_before.logo_path else nullif(pg_catalog.btrim(p_logo_path), '') end;
  v_cover_path := case when p_cover_path is null then v_before.cover_path else nullif(pg_catalog.btrim(p_cover_path), '') end;
  if not private.is_valid_merchant_image_url(v_logo_path, v_before.owner_id, v_before.id)
    or not private.is_valid_merchant_image_url(v_cover_path, v_before.owner_id, v_before.id) then
    raise exception 'Store images must be uploaded to this merchant store folder';
  end if;

  update public.merchant_businesses
  set name = pg_catalog.btrim(p_name),
      business_type = p_business_type,
      public_address = nullif(pg_catalog.btrim(p_public_address), ''),
      description = nullif(pg_catalog.btrim(p_description), ''),
      delivery_fee_kobo = p_delivery_fee_kobo,
      operating_hours = v_hours,
      logo_path = v_logo_path,
      cover_path = v_cover_path,
      updated_at = pg_catalog.statement_timestamp()
  where id = p_business_id;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    (select auth.uid()),
    'merchant.store_profile_updated',
    'merchant_businesses',
    p_business_id::text,
    pg_catalog.jsonb_build_object(
      'name', v_before.name,
      'business_type', v_before.business_type,
      'public_address', v_before.public_address,
      'description', v_before.description,
      'delivery_fee_kobo', v_before.delivery_fee_kobo,
      'operating_hours', v_before.operating_hours,
      'logo_path', v_before.logo_path,
      'cover_path', v_before.cover_path
    ),
    pg_catalog.jsonb_build_object(
      'name', pg_catalog.btrim(p_name),
      'business_type', p_business_type,
      'public_address', nullif(pg_catalog.btrim(p_public_address), ''),
      'description', nullif(pg_catalog.btrim(p_description), ''),
      'delivery_fee_kobo', p_delivery_fee_kobo,
      'operating_hours', v_hours,
      'logo_path', v_logo_path,
      'cover_path', v_cover_path
    )
  );
end;
$function$;

revoke all on function public.merchant_update_store_profile_extended(uuid, text, text, text, text, bigint, jsonb, text, text) from public, anon;
grant execute on function public.merchant_update_store_profile_extended(uuid, text, text, text, text, bigint, jsonb, text, text) to authenticated;

notify pgrst, 'reload schema';
