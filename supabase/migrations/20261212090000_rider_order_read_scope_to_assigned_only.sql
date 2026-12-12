-- Limit direct rider reads to orders assigned to that rider.
-- Unassigned paid orders are delivered to the selected rider through the
-- SECURITY DEFINER rider_get_dispatch_offers() RPC, which checks the
-- rider_dispatch_offers recipient and expiry before returning an order.

drop policy if exists orders_rider_read on public.orders;
create policy orders_rider_read
on public.orders
for select
to authenticated
using (
  assigned_rider_id = (select auth.uid())
  and (select private.has_approved_role('rider'::public.univery_role))
  and (select private.is_current_user_active())
  and exists (
    select 1
    from public.rider_profiles rp
    where rp.user_id = (select auth.uid())
      and rp.status = 'approved'
      and rp.campus_id = orders.campus_id
  )
);

drop policy if exists order_items_rider_read on public.order_items;
create policy order_items_rider_read
on public.order_items
for select
to authenticated
using (
  (select private.has_approved_role('rider'::public.univery_role))
  and (select private.is_current_user_active())
  and exists (
    select 1
    from public.orders o
    join public.rider_profiles rp
      on rp.user_id = (select auth.uid())
     and rp.status = 'approved'
     and rp.campus_id = o.campus_id
    where o.id = order_items.order_id
      and o.assigned_rider_id = (select auth.uid())
  )
);
