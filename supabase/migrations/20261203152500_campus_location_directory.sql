create table public.campus_delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 120),
  locality text not null check (length(btrim(locality)) between 2 and 120),
  boundary_geojson jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'active', 'inactive')),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(boundary_geojson) = 'object'),
  check (boundary_geojson ->> 'type' = 'Polygon'),
  check (jsonb_typeof(boundary_geojson -> 'coordinates') = 'array')
);

create table public.campus_locations (
  id uuid primary key default gen_random_uuid(),
  canonical_name text not null check (length(btrim(canonical_name)) between 2 and 180),
  normalized_name text generated always as (
    lower(regexp_replace(btrim(canonical_name), '[^[:alnum:]]+', ' ', 'g'))
  ) stored,
  alternate_names text[] not null default '{}',
  category text not null check (category in (
    'university_building', 'hostel_accommodation', 'food_vendor', 'grocery_supermarket',
    'shops_essentials', 'laundry', 'pharmacy_health', 'transport_junction',
    'public_landmark', 'approved_service'
  )),
  subcategory text check (subcategory is null or length(subcategory) <= 80),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  address text check (address is null or length(address) <= 300),
  locality text not null check (length(btrim(locality)) between 2 and 120),
  location_scope text not null check (location_scope in ('on_campus', 'off_campus')),
  description text check (description is null or length(description) <= 1200),
  opening_hours text check (opening_hours is null or length(opening_hours) <= 500),
  contact_info text check (contact_info is null or length(contact_info) <= 300),
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'verified', 'rejected', 'merged')),
  source_references jsonb not null default '[]'::jsonb
    check (jsonb_typeof(source_references) = 'array'),
  google_maps_place_id text check (google_maps_place_id is null or length(google_maps_place_id) <= 200),
  osm_type text check (osm_type is null or osm_type in ('node', 'way', 'relation')),
  osm_id text check (osm_id is null or length(osm_id) <= 80),
  delivery_zone_id uuid references public.campus_delivery_zones(id) on delete set null,
  is_active boolean not null default true,
  merged_into_id uuid references public.campus_locations(id) on delete restrict,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewer_note text check (reviewer_note is null or length(reviewer_note) <= 1200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((osm_type is null) = (osm_id is null)),
  check (
    (verification_status = 'merged' and merged_into_id is not null and not is_active)
    or (verification_status <> 'merged' and merged_into_id is null)
  )
);

create unique index campus_locations_osm_identity_idx
  on public.campus_locations (osm_type, osm_id) where osm_id is not null;
create unique index campus_locations_google_place_id_idx
  on public.campus_locations (google_maps_place_id) where google_maps_place_id is not null;
create index campus_locations_public_map_idx
  on public.campus_locations (location_scope, category, latitude, longitude)
  where verification_status = 'verified' and is_active;
create index campus_locations_review_idx
  on public.campus_locations (verification_status, updated_at desc);
create index campus_locations_name_idx on public.campus_locations (normalized_name);
create index campus_locations_zone_idx on public.campus_locations (delivery_zone_id);
create index campus_delivery_zones_status_idx on public.campus_delivery_zones (status, locality);

create trigger campus_locations_set_updated_at
before update on public.campus_locations
for each row execute function private.set_updated_at();
create trigger campus_delivery_zones_set_updated_at
before update on public.campus_delivery_zones
for each row execute function private.set_updated_at();

alter table public.campus_locations enable row level security;
alter table public.campus_delivery_zones enable row level security;
revoke all on public.campus_locations, public.campus_delivery_zones from public, anon, authenticated;

grant select (id, canonical_name, alternate_names, category, subcategory, latitude, longitude,
  address, locality, location_scope, description, opening_hours, contact_info, verification_status,
  source_references, google_maps_place_id, osm_type, osm_id, delivery_zone_id, is_active,
  created_at, updated_at)
on public.campus_locations to anon;
grant select on public.campus_locations, public.campus_delivery_zones to authenticated;
grant select (id, name, locality, boundary_geojson, status, created_at, updated_at)
on public.campus_delivery_zones to anon;

create policy campus_locations_public_verified_read
on public.campus_locations for select to anon, authenticated
using (verification_status = 'verified' and is_active);
create policy campus_locations_admin_read
on public.campus_locations for select to authenticated
using (private.has_admin_permission('locations'));
create policy campus_delivery_zones_public_active_read
on public.campus_delivery_zones for select to anon, authenticated
using (status = 'active');
create policy campus_delivery_zones_admin_read
on public.campus_delivery_zones for select to authenticated
using (private.has_admin_permission('locations'));

create or replace function public.admin_save_campus_location(
  p_location_id uuid,
  p_canonical_name text,
  p_alternate_names text[],
  p_category text,
  p_subcategory text,
  p_latitude double precision,
  p_longitude double precision,
  p_address text,
  p_locality text,
  p_location_scope text,
  p_description text,
  p_opening_hours text,
  p_contact_info text,
  p_source_references jsonb,
  p_osm_type text,
  p_osm_id text,
  p_google_maps_place_id text,
  p_delivery_zone_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_before jsonb;
begin
  if not private.has_admin_permission('locations') then
    raise exception 'Location management permission required' using errcode = '42501';
  end if;
  if p_canonical_name is null or length(btrim(p_canonical_name)) not between 2 and 180
    or p_locality is null or length(btrim(p_locality)) not between 2 and 120
    or p_category not in (
      'university_building', 'hostel_accommodation', 'food_vendor', 'grocery_supermarket',
      'shops_essentials', 'laundry', 'pharmacy_health', 'transport_junction',
      'public_landmark', 'approved_service'
    )
    or p_location_scope not in ('on_campus', 'off_campus')
    or p_latitude is null or p_latitude not between -90 and 90
    or p_longitude is null or p_longitude not between -180 and 180
    or p_source_references is null or jsonb_typeof(p_source_references) <> 'array' then
    raise exception 'Valid name, category, coordinates, locality, scope, and source references are required';
  end if;
  if p_osm_type is distinct from null and p_osm_type not in ('node', 'way', 'relation') then
    raise exception 'Invalid OpenStreetMap object type';
  end if;
  if jsonb_array_length(p_source_references) = 0 or exists (
    select 1
    from jsonb_array_elements(p_source_references) as entry(value)
    where jsonb_typeof(entry.value) <> 'object'
      or nullif(btrim(entry.value ->> 'source'), '') is null
      or coalesce(entry.value ->> 'url', '') !~ '^https://[^[:space:]]+$'
  ) then
    raise exception 'Each source reference must include a source name and public HTTPS URL';
  end if;
  if (p_osm_type is null) <> (p_osm_id is null) then
    raise exception 'Both OpenStreetMap type and ID are required together';
  end if;
  if p_delivery_zone_id is not null and not exists (
    select 1 from public.campus_delivery_zones z
    where z.id = p_delivery_zone_id and z.status = 'active'
  ) then
    raise exception 'Only active delivery zones can be assigned to a location';
  end if;

  if p_location_id is null then
    insert into public.campus_locations (
      canonical_name, alternate_names, category, subcategory, latitude, longitude, address,
      locality, location_scope, description, opening_hours, contact_info, source_references,
      osm_type, osm_id, google_maps_place_id, delivery_zone_id, created_by
    ) values (
      btrim(p_canonical_name), coalesce(p_alternate_names, '{}'), p_category, nullif(btrim(p_subcategory), ''),
      p_latitude, p_longitude, nullif(btrim(p_address), ''), btrim(p_locality), p_location_scope,
      nullif(btrim(p_description), ''), nullif(btrim(p_opening_hours), ''),
      nullif(btrim(p_contact_info), ''), p_source_references, p_osm_type, p_osm_id,
      nullif(btrim(p_google_maps_place_id), ''), p_delivery_zone_id, (select auth.uid())
    ) returning id into v_id;
  else
    select pg_catalog.to_jsonb(l) into v_before
    from public.campus_locations as l where l.id = p_location_id for update;
    if not found then raise exception 'Campus location not found'; end if;
    update public.campus_locations
    set canonical_name = btrim(p_canonical_name),
        alternate_names = coalesce(p_alternate_names, '{}'),
        category = p_category,
        subcategory = nullif(btrim(p_subcategory), ''),
        latitude = p_latitude,
        longitude = p_longitude,
        address = nullif(btrim(p_address), ''),
        locality = btrim(p_locality),
        location_scope = p_location_scope,
        description = nullif(btrim(p_description), ''),
        opening_hours = nullif(btrim(p_opening_hours), ''),
        contact_info = nullif(btrim(p_contact_info), ''),
        source_references = p_source_references,
        osm_type = p_osm_type,
        osm_id = p_osm_id,
        google_maps_place_id = nullif(btrim(p_google_maps_place_id), ''),
        delivery_zone_id = p_delivery_zone_id,
        verification_status = 'unverified',
        is_active = true,
        merged_into_id = null,
        reviewed_by = null,
        reviewer_note = null
    where id = p_location_id
    returning id into v_id;
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
  values ((select auth.uid()), 'campus_location.saved', 'campus_location', v_id::text, v_before,
    pg_catalog.jsonb_build_object('name', btrim(p_canonical_name), 'status', 'unverified'));
  return v_id;
end;
$$;

create or replace function public.admin_review_campus_location(
  p_location_id uuid,
  p_decision text,
  p_reviewer_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_location public.campus_locations%rowtype;
begin
  if not private.has_admin_permission('locations') then
    raise exception 'Location management permission required' using errcode = '42501';
  end if;
  if p_decision not in ('verified', 'rejected') then
    raise exception 'Location can only be verified or rejected';
  end if;
  if p_reviewer_note is not null and length(p_reviewer_note) > 1200 then
    raise exception 'Reviewer note is too long';
  end if;
  select * into v_location from public.campus_locations where id = p_location_id for update;
  if not found or v_location.verification_status = 'merged' then
    raise exception 'Reviewable location not found';
  end if;
  if p_decision = 'verified' and not exists (
    select 1
    from jsonb_array_elements(v_location.source_references) as entry(value)
    where jsonb_typeof(entry.value) = 'object'
      and nullif(btrim(entry.value ->> 'source'), '') is not null
      and coalesce(entry.value ->> 'url', '') ~ '^https://[^[:space:]]+$'
  ) then
    raise exception 'At least one public HTTPS source reference is required before verification';
  end if;

  update public.campus_locations
  set verification_status = p_decision,
      is_active = p_decision = 'verified',
      reviewed_by = (select auth.uid()),
      reviewer_note = p_reviewer_note
  where id = p_location_id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
  values ((select auth.uid()), 'campus_location.' || p_decision, 'campus_location', p_location_id::text,
    pg_catalog.jsonb_build_object('verification_status', v_location.verification_status, 'is_active', v_location.is_active),
    pg_catalog.jsonb_build_object('verification_status', p_decision, 'reviewer_note', p_reviewer_note));
end;
$$;

create or replace function public.admin_merge_campus_locations(
  p_primary_id uuid,
  p_duplicate_id uuid,
  p_reviewer_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_primary public.campus_locations%rowtype;
  v_duplicate public.campus_locations%rowtype;
begin
  if not private.has_admin_permission('locations') then
    raise exception 'Location management permission required' using errcode = '42501';
  end if;
  if p_primary_id is null or p_duplicate_id is null or p_primary_id = p_duplicate_id then
    raise exception 'Select two different locations';
  end if;
  if p_reviewer_note is not null and length(p_reviewer_note) > 1200 then
    raise exception 'Reviewer note is too long';
  end if;
  select * into v_primary from public.campus_locations where id = p_primary_id for update;
  select * into v_duplicate from public.campus_locations where id = p_duplicate_id for update;
  if v_primary.id is null or v_duplicate.id is null
    or v_primary.verification_status = 'merged' or v_duplicate.verification_status = 'merged' then
    raise exception 'Both locations must exist and must not already be merged';
  end if;

  update public.campus_locations
  set alternate_names = array(
        select distinct btrim(value) from unnest(
          v_primary.alternate_names || array[v_duplicate.canonical_name] || v_duplicate.alternate_names
        ) as value where btrim(value) <> ''
      ),
      source_references = (
        select coalesce(pg_catalog.jsonb_agg(distinct source), '[]'::jsonb)
        from pg_catalog.jsonb_array_elements(v_primary.source_references || v_duplicate.source_references) as refs(source)
      ),
      verification_status = case
        when v_primary.verification_status = 'verified' or v_duplicate.verification_status = 'verified' then 'unverified'
        else v_primary.verification_status
      end,
      is_active = false,
      reviewed_by = null,
      reviewer_note = null
  where id = p_primary_id;
  update public.campus_locations
  set verification_status = 'merged',
      is_active = false,
      merged_into_id = p_primary_id,
      reviewed_by = (select auth.uid()),
      reviewer_note = p_reviewer_note
  where id = p_duplicate_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
  values ((select auth.uid()), 'campus_location.merged', 'campus_location', p_duplicate_id::text,
    pg_catalog.jsonb_build_object('canonical_name', v_duplicate.canonical_name, 'location_id', p_duplicate_id),
    pg_catalog.jsonb_build_object('canonical_location_id', p_primary_id, 'reviewer_note', p_reviewer_note));
end;
$$;

create or replace function public.admin_set_campus_location_active(p_location_id uuid, p_is_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before boolean;
  v_status text;
begin
  if not private.has_admin_permission('locations') then
    raise exception 'Location management permission required' using errcode = '42501';
  end if;
  select is_active, verification_status into v_before, v_status
  from public.campus_locations where id = p_location_id for update;
  if not found then raise exception 'Campus location not found'; end if;
  if p_is_active and v_status <> 'verified' then
    raise exception 'Only verified locations can be activated';
  end if;
  update public.campus_locations set is_active = p_is_active where id = p_location_id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
  values ((select auth.uid()), case when p_is_active then 'campus_location.activated' else 'campus_location.deactivated' end,
    'campus_location', p_location_id::text, pg_catalog.jsonb_build_object('is_active', v_before),
    pg_catalog.jsonb_build_object('is_active', p_is_active));
end;
$$;

create or replace function public.admin_save_campus_delivery_zone(
  p_zone_id uuid,
  p_name text,
  p_locality text,
  p_boundary_geojson jsonb,
  p_status text default 'draft'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_ring jsonb;
  v_point jsonb;
  v_first jsonb;
  v_last jsonb;
  v_index integer;
  v_lon double precision;
  v_lat double precision;
  v_before jsonb;
begin
  if not private.has_admin_permission('locations') then
    raise exception 'Location management permission required' using errcode = '42501';
  end if;
  if p_name is null or length(btrim(p_name)) not between 2 and 120
    or p_locality is null or length(btrim(p_locality)) not between 2 and 120
    or p_status not in ('draft', 'active', 'inactive')
    or p_boundary_geojson is null
    or p_boundary_geojson ->> 'type' <> 'Polygon'
    or jsonb_typeof(p_boundary_geojson -> 'coordinates') <> 'array'
    or jsonb_array_length(p_boundary_geojson -> 'coordinates') = 0 then
    raise exception 'A named delivery zone and Polygon boundary are required';
  end if;
  v_ring := p_boundary_geojson -> 'coordinates' -> 0;
  if jsonb_typeof(v_ring) <> 'array' or jsonb_array_length(v_ring) < 4 then
    raise exception 'A zone boundary must have at least four points';
  end if;
  v_first := v_ring -> 0;
  v_last := v_ring -> (jsonb_array_length(v_ring) - 1);
  if v_first is distinct from v_last then
    raise exception 'The zone boundary must be closed';
  end if;
  for v_point in select value from jsonb_array_elements(v_ring) loop
    if jsonb_typeof(v_point) <> 'array' or jsonb_array_length(v_point) < 2 then
      raise exception 'Every zone point must contain longitude and latitude';
    end if;
    v_lon := (v_point ->> 0)::double precision;
    v_lat := (v_point ->> 1)::double precision;
    if v_lon not between -180 and 180 or v_lat not between -90 and 90 then
      raise exception 'Zone coordinates are outside valid geographic bounds';
    end if;
  end loop;

  if p_zone_id is null then
    insert into public.campus_delivery_zones (name, locality, boundary_geojson, status, created_by, updated_by)
    values (btrim(p_name), btrim(p_locality), p_boundary_geojson, p_status, (select auth.uid()), (select auth.uid()))
    returning id into v_id;
  else
    select pg_catalog.to_jsonb(z) into v_before from public.campus_delivery_zones z
    where z.id = p_zone_id for update;
    if not found then raise exception 'Delivery zone not found'; end if;
    update public.campus_delivery_zones
    set name = btrim(p_name), locality = btrim(p_locality), boundary_geojson = p_boundary_geojson,
        status = p_status, updated_by = (select auth.uid())
    where id = p_zone_id returning id into v_id;
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
  values ((select auth.uid()), 'campus_delivery_zone.saved', 'campus_delivery_zone', v_id::text, v_before,
    pg_catalog.jsonb_build_object('name', btrim(p_name), 'locality', btrim(p_locality), 'status', p_status));
  return v_id;
end;
$$;

revoke all on function public.admin_save_campus_location(uuid,text,text[],text,text,double precision,double precision,text,text,text,text,text,text,jsonb,text,text,text,uuid) from public, anon;
revoke all on function public.admin_review_campus_location(uuid,text,text) from public, anon;
revoke all on function public.admin_merge_campus_locations(uuid,uuid,text) from public, anon;
revoke all on function public.admin_set_campus_location_active(uuid,boolean) from public, anon;
revoke all on function public.admin_save_campus_delivery_zone(uuid,text,text,jsonb,text) from public, anon;
grant execute on function public.admin_save_campus_location(uuid,text,text[],text,text,double precision,double precision,text,text,text,text,text,text,jsonb,text,text,text,uuid) to authenticated;
grant execute on function public.admin_review_campus_location(uuid,text,text) to authenticated;
grant execute on function public.admin_merge_campus_locations(uuid,uuid,text) to authenticated;
grant execute on function public.admin_set_campus_location_active(uuid,boolean) to authenticated;
grant execute on function public.admin_save_campus_delivery_zone(uuid,text,text,jsonb,text) to authenticated;

create or replace function public.admin_set_staff_permission(p_user_id uuid, p_permission text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before text[];
begin
  if not private.is_univery_owner() or not private.is_current_user_active()
    or not private.has_approved_role('admin'::public.univery_role) then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = (select auth.uid()) then
    raise exception 'Select a different existing user';
  end if;
  if not exists (
    select 1 from auth.users u
    join public.profiles p on p.id = u.id
    where u.id = p_user_id
      and u.email_confirmed_at is not null
      and p.suspended_at is null
  ) then
    raise exception 'Staff recipients must have a verified, active UNIVERY account';
  end if;
  if p_permission not in (
    'orders', 'live_deliveries', 'finance', 'influencers', 'analytics', 'support', 'fraud',
    'applications', 'merchants', 'customers', 'products', 'campuses', 'universities',
    'referrals', 'audit', 'settings', 'locations'
  ) then
    raise exception 'Invalid staff permission';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'User account does not exist';
  end if;

  select array_agg(permission order by permission) into v_before
  from public.admin_staff_permissions where user_id = p_user_id;
  insert into public.user_roles (user_id, role, status, approved_by, approved_at)
  values (p_user_id, 'admin'::public.univery_role, 'approved', (select auth.uid()), pg_catalog.statement_timestamp())
  on conflict (user_id, role) do update
  set status = 'approved', approved_by = (select auth.uid()), approved_at = pg_catalog.statement_timestamp();
  delete from public.admin_staff_permissions where user_id = p_user_id;
  insert into public.admin_staff_permissions (user_id, permission, granted_by)
  values (p_user_id, p_permission, (select auth.uid()));
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
  values ((select auth.uid()), 'admin.staff_permission_granted', 'admin_staff_permissions', p_user_id::text,
    pg_catalog.jsonb_build_object('permissions', coalesce(v_before, '{}'::text[])),
    pg_catalog.jsonb_build_object('permission', p_permission, 'role_status', 'approved'));
end;
$$;
revoke all on function public.admin_set_staff_permission(uuid,text) from public, anon;
grant execute on function public.admin_set_staff_permission(uuid,text) to authenticated;
