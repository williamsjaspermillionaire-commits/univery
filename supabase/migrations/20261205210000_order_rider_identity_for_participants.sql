create or replace function public.get_my_order_rider_identities()
returns table (
  order_id uuid,
  rider_id uuid,
  first_name text,
  avatar_path text,
  vehicle_type text,
  vehicle_make_model text,
  vehicle_color text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    o.id as order_id,
    rp.user_id as rider_id,
    split_part(btrim(p.full_name), ' ', 1) as first_name,
    p.avatar_path,
    rp.vehicle_type,
    rp.vehicle_make_model,
    rp.vehicle_color
  from public.orders o
  join public.rider_profiles rp
    on rp.user_id = o.assigned_rider_id
   and rp.status = 'approved'
  join public.profiles p
    on p.id = rp.user_id
   and p.suspended_at is null
  where (select auth.uid()) is not null
    and (select private.is_current_user_active())
    and o.payment_status = 'paid'
    and o.status in (
      'rider_assigned',
      'picked_up',
      'in_transit',
      'arriving',
      'delivery_pending_confirmation'
    )
    and o.assigned_rider_id is not null
    and (
      o.customer_id = (select auth.uid())
      or exists (
        select 1
        from public.merchant_businesses b
        where b.id = o.business_id
          and b.owner_id = (select auth.uid())
      )
    );
$function$;

revoke all on function public.get_my_order_rider_identities() from public, anon;
grant execute on function public.get_my_order_rider_identities() to authenticated;

comment on function public.get_my_order_rider_identities() is
  'Returns only first name, profile photo path and vehicle details for the approved rider assigned to the authenticated user’s active paid customer or merchant orders.';
