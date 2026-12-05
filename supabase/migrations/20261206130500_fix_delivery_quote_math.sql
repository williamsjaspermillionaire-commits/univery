-- Source migration applied to the connected UNIVERY Supabase project.
-- Fix Postgres LEAST/GREATEST expression usage in the delivery quote helper.
-- Keep a tiny epsilon so floating-point noise does not charge an extra kilometre at an exact kilometre boundary.
create or replace function private.delivery_quote_for_points(
  p_merchant_latitude double precision,
  p_merchant_longitude double precision,
  p_merchant_accuracy_m double precision,
  p_customer_latitude double precision,
  p_customer_longitude double precision,
  p_customer_accuracy_m double precision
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
  order by z.name
  limit 1;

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
    'eligible', true,
    'zone_name', v_zone_name,
    'distance_km', pg_catalog.round(v_distance_km::numeric, 2),
    'chargeable_km', v_chargeable_km,
    'delivery_fee_kobo', v_delivery_fee_kobo
  );
end;
$$;