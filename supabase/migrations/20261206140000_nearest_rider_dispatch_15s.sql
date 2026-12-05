-- Offer each paid ready order to the closest eligible rider with a fresh, accurate GPS position.
-- A rider has 15 seconds to accept or decline; the rider workspace polls every 5 seconds.
-- Freshness allows the existing 45-second location heartbeat while excluding stale locations.

create or replace function private.dispatch_order_to_next_rider(p_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  o public.orders%rowtype;
  r uuid;
begin
  select * into o
  from public.orders
  where id = p_order_id
  for update;

  if not found
    or o.status <> 'ready_for_pickup'
    or o.payment_status <> 'paid'
    or o.assigned_rider_id is not null then
    return null;
  end if;

  update public.rider_dispatch_offers
  set status = 'expired', responded_at = now()
  where order_id = p_order_id
    and status = 'offered'
    and expires_at <= now();

  select rp.user_id
  into r
  from public.rider_profiles rp
  join public.user_roles ur
    on ur.user_id = rp.user_id
   and ur.role = 'rider'::public.univery_role
   and ur.status = 'approved'
  join public.profiles p
    on p.id = rp.user_id
   and p.suspended_at is null
  join public.rider_live_locations rl
    on rl.user_id = rp.user_id
   and rl.availability = 'available'
   and rl.updated_at > now() - interval '90 seconds'
   and rl.accuracy_m is not null
   and rl.accuracy_m <= 100
  join public.merchant_businesses b
    on b.id = o.business_id
   and b.latitude is not null
   and b.longitude is not null
   and b.location_accuracy_m is not null
   and b.location_accuracy_m <= 100
  cross join lateral (
    select
      2 * 6371.0088 * pg_catalog.asin(pg_catalog.sqrt(least(
        1::double precision,
        pg_catalog.power(pg_catalog.sin(pg_catalog.radians(rl.latitude - b.latitude) / 2), 2)
        + pg_catalog.cos(pg_catalog.radians(b.latitude))
          * pg_catalog.cos(pg_catalog.radians(rl.latitude))
          * pg_catalog.power(pg_catalog.sin(pg_catalog.radians(rl.longitude - b.longitude) / 2), 2)
      ))) as distance_km
  ) distance
  where rp.status = 'approved'
    and rp.is_available
    and rp.campus_id = o.campus_id
    and rl.latitude between -90 and 90
    and rl.longitude between -180 and 180
    and not exists (
      select 1 from public.orders a
      where a.assigned_rider_id = rp.user_id
        and a.status in ('rider_assigned', 'picked_up', 'in_transit', 'arriving')
    )
    and not exists (
      select 1 from public.rider_dispatch_offers x
      where x.order_id = p_order_id
        and x.rider_id = rp.user_id
    )
  order by
    distance.distance_km,
    (select count(*) from public.rider_dispatch_offers x
      where x.rider_id = rp.user_id
        and x.status = 'offered'
        and x.expires_at > now()),
    rp.created_at
  limit 1;

  if r is null then
    return null;
  end if;

  insert into public.rider_dispatch_offers(order_id, rider_id, expires_at)
  values (p_order_id, r, now() + interval '15 seconds');

  return r;
end
$function$;

comment on function private.dispatch_order_to_next_rider(uuid) is
  'Offers paid ready orders sequentially to the closest available approved campus rider with a fresh GPS fix; each offer expires after 15 seconds.';
