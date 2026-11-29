create policy "customers can view their active order rider location"
on public.rider_live_locations
for select
to authenticated
using (
  availability = 'available'
  and updated_at > (pg_catalog.now() - interval '2 minutes')
  and exists (
    select 1
    from public.orders o
    where o.assigned_rider_id = rider_live_locations.user_id
      and o.customer_id = (select auth.uid())
      and o.payment_status = 'paid'
      and o.status in ('rider_assigned','picked_up','in_transit')
  )
);

alter publication supabase_realtime add table public.rider_live_locations;
