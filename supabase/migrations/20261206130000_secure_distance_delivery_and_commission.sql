-- UNIVERY launch-readiness: server-authoritative campus delivery quotes and settlement split.
-- Requires precise customer and merchant GPS pins and a reviewed active GeoJSON delivery zone.
-- Distance pricing: ₦500 for the first chargeable kilometre, then ₦200 per additional kilometre.
-- Merchant commission: 10% of goods subtotal on completed/paid orders; VAT remains separate.

alter table public.customer_addresses
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists location_accuracy_m double precision,
  add column if not exists location_captured_at timestamptz;

alter table public.customer_addresses
  drop constraint if exists customer_addresses_latitude_valid,
  drop constraint if exists customer_addresses_longitude_valid,
  drop constraint if exists customer_addresses_accuracy_valid;

alter table public.customer_addresses
  add constraint customer_addresses_latitude_valid check (latitude is null or latitude between -90 and 90),
  add constraint customer_addresses_longitude_valid check (longitude is null or longitude between -180 and 180),
  add constraint customer_addresses_accuracy_valid check (location_accuracy_m is null or location_accuracy_m between 0 and 100000);

alter table public.orders
  add column if not exists merchant_commission_kobo bigint generated always as (
    pg_catalog.round(subtotal_kobo::numeric * 10 / 100)::bigint
  ) stored,
  add column if not exists merchant_net_kobo bigint generated always as (
    subtotal_kobo - pg_catalog.round(subtotal_kobo::numeric * 10 / 100)::bigint
  ) stored;

comment on column public.orders.merchant_commission_kobo is
  'UNIVERY merchant commission: 10% of goods subtotal. Accrued only for paid completed orders.';
comment on column public.orders.merchant_net_kobo is
  'Merchant goods proceeds after the 10% UNIVERY commission, before any other agreed adjustments.';

create or replace function private.geojson_polygon_contains(
  p_polygon jsonb, p_latitude double precision, p_longitude double precision
)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_ring jsonb;
  v_count integer;
  v_i integer;
  v_x1 double precision;
  v_y1 double precision;
  v_x2 double precision;
  v_y2 double precision;
  v_inside boolean := false;
begin
  if p_polygon is null or p_polygon ->> 'type' <> 'Polygon'
    or jsonb_typeof(p_polygon -> 'coordinates') <> 'array'
    or jsonb_array_length(p_polygon -> 'coordinates') = 0 then return false; end if;
  v_ring := p_polygon -> 'coordinates' -> 0;
  if jsonb_typeof(v_ring) <> 'array' then return false; end if;
  v_count := jsonb_array_length(v_ring);
  if v_count < 4 then return false; end if;
  for v_i in 0..(v_count - 2) loop
    v_x1 := ((v_ring -> v_i) ->> 0)::double precision;
    v_y1 := ((v_ring -> v_i) ->> 1)::double precision;
    v_x2 := ((v_ring -> (v_i + 1)) ->> 0)::double precision;
    v_y2 := ((v_ring -> (v_i + 1)) ->> 1)::double precision;
    if ((v_y1 > p_latitude) <> (v_y2 > p_latitude))
      and p_longitude < ((v_x2 - v_x1) * (p_latitude - v_y1) / (v_y2 - v_y1) + v_x1) then
      v_inside := not v_inside;
    end if;
  end loop;
  return v_inside;
exception when others then return false;
end;
$$;

create or replace function private.delivery_quote_for_points(
  p_merchant_latitude double precision, p_merchant_longitude double precision,
  p_merchant_accuracy_m double precision, p_customer_latitude double precision,
  p_customer_longitude double precision, p_customer_accuracy_m double precision
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_a double precision;
  v_distance_km double precision;
  v_chargeable_km integer;
  v_delivery_fee_kobo bigint;
  v_zone_name text;
begin
  if p_merchant_latitude is null or p_merchant_longitude is null
    or p_merchant_accuracy_m is null or p_merchant_accuracy_m > 100 then
    raise exception 'The store needs a precise GPS pin (100 metres accuracy or better) before delivery can be quoted.';
  end if;
  if p_customer_latitude is null or p_customer_longitude is null
    or p_customer_accuracy_m is null or p_customer_accuracy_m > 100 then
    raise exception 'Save your delivery address with a precise GPS pin (100 metres accuracy or better).';
  end if;
  if p_merchant_latitude not between -90 and 90 or p_customer_latitude not between -90 and 90
    or p_merchant_longitude not between -180 and 180 or p_customer_longitude not between -180 and 180 then
    raise exception 'A delivery pin is outside valid geographic coordinates.';
  end if;

  select z.name into v_zone_name
  from public.campus_delivery_zones z
  where z.status = 'active'
    and private.geojson_polygon_contains(z.boundary_geojson, p_merchant_latitude, p_merchant_longitude)
    and private.geojson_polygon_contains(z.boundary_geojson, p_customer_latitude, p_customer_longitude)
  order by z.name limit 1;
  if v_zone_name is null then
    raise exception 'Delivery is not available between this store and address. An active UNIVERY delivery zone must cover both pins.';
  end if;

  v_a :=
    pg_catalog.sin(pg_catalog.radians(p_customer_latitude - p_merchant_latitude) / 2) ^ 2
    + pg_catalog.cos(pg_catalog.radians(p_merchant_latitude))
      * pg_catalog.cos(pg_catalog.radians(p_customer_latitude))
      * pg_catalog.sin(pg_catalog.radians(p_customer_longitude - p_merchant_longitude) / 2) ^ 2;
  v_distance_km := 2 * 6371.0088 * pg_catalog.asin(pg_catalog.sqrt(least(1::double precision, v_a)));
  v_chargeable_km := greatest(1, pg_catalog.ceil(v_distance_km - 0.000001)::integer);
  v_delivery_fee_kobo := 50000 + ((v_chargeable_km - 1) * 20000);
  return pg_catalog.jsonb_build_object(
    'eligible', true, 'zone_name', v_zone_name,
    'distance_km', pg_catalog.round(v_distance_km::numeric, 2),
    'chargeable_km', v_chargeable_km, 'delivery_fee_kobo', v_delivery_fee_kobo
  );
end;
$$;

create or replace function public.quote_delivery_for_cart(p_cart_id uuid, p_address_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_cart public.shopping_carts%rowtype;
  v_business public.merchant_businesses%rowtype;
  v_address public.customer_addresses%rowtype;
begin
  if v_user_id is null or not private.is_current_user_active()
    or not private.has_approved_role('customer'::public.univery_role) then
    raise exception 'Active customer access required' using errcode = '42501';
  end if;
  select c.* into v_cart from public.shopping_carts c
  where c.id = p_cart_id and c.customer_id = v_user_id;
  if not found then raise exception 'Cart not found'; end if;
  select b.* into v_business from public.merchant_businesses b
  where b.id = v_cart.business_id and b.status = 'approved' and b.is_open;
  if not found then raise exception 'This business is not accepting orders'; end if;
  select a.* into v_address from public.customer_addresses a
  where a.id = p_address_id and a.customer_id = v_user_id and a.campus_id = v_business.campus_id;
  if not found then raise exception 'Choose a delivery address in this business campus'; end if;
  return private.delivery_quote_for_points(
    v_business.latitude, v_business.longitude, v_business.location_accuracy_m,
    v_address.latitude, v_address.longitude, v_address.location_accuracy_m
  );
end;
$$;

revoke all on function public.quote_delivery_for_cart(uuid, uuid) from public, anon;
grant execute on function public.quote_delivery_for_cart(uuid, uuid) to authenticated;

create or replace function public.create_order_from_cart(
  p_cart_id uuid, p_address_id uuid, p_customer_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_cart public.shopping_carts%rowtype;
  v_business public.merchant_businesses%rowtype;
  v_address public.customer_addresses%rowtype;
  v_item record;
  v_order_id uuid := pg_catalog.gen_random_uuid();
  v_subtotal bigint := 0;
  v_delivery_quote jsonb;
  v_delivery_fee bigint;
  v_cart_item_count integer := 0;
  v_processed_item_count integer := 0;
begin
  if v_user_id is null or not private.is_current_user_active()
    or not private.has_approved_role('customer'::public.univery_role) then
    raise exception 'Active customer access required' using errcode = '42501';
  end if;
  if p_customer_note is not null and length(p_customer_note) > 1000 then raise exception 'Customer note is too long'; end if;
  select c.* into v_cart from public.shopping_carts c
  where c.id = p_cart_id and c.customer_id = v_user_id for update;
  if not found then raise exception 'Cart not found'; end if;
  select b.* into v_business from public.merchant_businesses b
  where b.id = v_cart.business_id for share;
  if not found or v_business.status <> 'approved' or not v_business.is_open then
    raise exception 'This business is not accepting orders';
  end if;
  select a.* into v_address from public.customer_addresses a
  where a.id = p_address_id and a.customer_id = v_user_id and a.campus_id = v_business.campus_id for share;
  if not found then raise exception 'Choose a delivery address in this business campus'; end if;

  v_delivery_quote := private.delivery_quote_for_points(
    v_business.latitude, v_business.longitude, v_business.location_accuracy_m,
    v_address.latitude, v_address.longitude, v_address.location_accuracy_m
  );
  v_delivery_fee := (v_delivery_quote ->> 'delivery_fee_kobo')::bigint;

  select count(*)::integer into v_cart_item_count from public.shopping_cart_items ci where ci.cart_id = v_cart.id;
  if v_cart_item_count = 0 then raise exception 'Your cart is empty'; end if;

  for v_item in
    select ci.product_id, ci.quantity, p.name as product_name, p.sku, p.image_path,
      p.price_kobo, p.is_available, inv.on_hand, inv.reserved
    from public.shopping_cart_items ci
    join public.products p on p.id = ci.product_id and p.business_id = ci.business_id
    join public.product_inventory inv on inv.product_id = p.id and inv.business_id = p.business_id
    where ci.cart_id = v_cart.id
      and (p.category_id is null or exists (
        select 1 from public.product_categories cat
        where cat.id = p.category_id and cat.business_id = p.business_id and cat.is_active
      ))
    order by ci.product_id for update of ci, p, inv
  loop
    v_processed_item_count := v_processed_item_count + 1;
    if not v_item.is_available then raise exception 'A product in this cart is no longer available'; end if;
    if v_item.on_hand - v_item.reserved < v_item.quantity then raise exception 'A product in this cart does not have enough stock'; end if;
    v_subtotal := v_subtotal + (v_item.price_kobo * v_item.quantity);
    update public.product_inventory inv set reserved = inv.reserved + v_item.quantity where inv.product_id = v_item.product_id;
  end loop;
  if v_processed_item_count <> v_cart_item_count then raise exception 'A product in this cart is no longer available'; end if;

  insert into public.orders (
    id, customer_id, business_id, campus_id, delivery_address_id, delivery_address_snapshot,
    customer_note, status, payment_status, subtotal_kobo, delivery_fee_kobo
  ) values (
    v_order_id, v_user_id, v_business.id, v_business.campus_id, v_address.id,
    pg_catalog.jsonb_build_object(
      'label', v_address.label, 'address_line1', v_address.address_line1,
      'address_line2', v_address.address_line2, 'delivery_instructions', v_address.delivery_instructions,
      'campus_id', v_address.campus_id, 'latitude', v_address.latitude,
      'longitude', v_address.longitude, 'location_accuracy_m', v_address.location_accuracy_m
    ),
    p_customer_note, 'awaiting_payment', 'pending', v_subtotal, v_delivery_fee
  );

  insert into public.order_items (
    order_id, business_id, product_id, product_name, sku_snapshot,
    image_path_snapshot, quantity, unit_price_kobo
  )
  select v_order_id, ci.business_id, p.id, p.name, p.sku, p.image_path, ci.quantity, p.price_kobo
  from public.shopping_cart_items ci
  join public.products p on p.id = ci.product_id and p.business_id = ci.business_id
  where ci.cart_id = v_cart.id;
  delete from public.shopping_cart_items ci where ci.cart_id = v_cart.id;
  return v_order_id;
end;
$function$;

comment on function public.create_order_from_cart(uuid, uuid, text) is
  'Creates an order only when the store and customer pins are precise and both fall inside an active delivery zone. Server calculates delivery fee and reserves stock atomically.';
