drop policy orders_rider_read on public.orders;
create policy orders_rider_read
on public.orders
for select
to authenticated
using (
  private.has_approved_role('rider'::public.univery_role)
  and private.is_current_user_active()
  and exists(select 1 from public.rider_profiles rp
    where rp.user_id=(select auth.uid()) and rp.status='approved' and rp.campus_id=orders.campus_id)
  and (
    assigned_rider_id=(select auth.uid())
    or (status='ready_for_pickup' and assigned_rider_id is null)
  )
);

drop policy order_items_rider_read on public.order_items;
create policy order_items_rider_read
on public.order_items
for select
to authenticated
using (
  private.has_approved_role('rider'::public.univery_role)
  and private.is_current_user_active()
  and exists(
    select 1 from public.orders o
    where o.id=order_items.order_id
      and o.campus_id in (
        select rp.campus_id from public.rider_profiles rp
        where rp.user_id=(select auth.uid()) and rp.status='approved'
      )
      and (
        o.assigned_rider_id=(select auth.uid())
        or (o.status='ready_for_pickup' and o.assigned_rider_id is null)
      )
  )
);
