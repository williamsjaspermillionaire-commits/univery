drop policy orders_rider_read on public.orders;
create policy orders_rider_read
on public.orders
for select
to authenticated
using (
  (
    assigned_rider_id=(select auth.uid())
    and private.has_approved_role('rider'::public.univery_role)
    and private.is_current_user_active()
  )
  or (
    status='ready_for_pickup'
    and assigned_rider_id is null
    and private.has_approved_role('rider'::public.univery_role)
    and private.is_current_user_active()
    and exists(
      select 1 from public.rider_profiles rp
      where rp.user_id=(select auth.uid())
        and rp.status='approved'
        and rp.campus_id=orders.campus_id
    )
  )
);

create policy order_items_rider_read
on public.order_items
for select
to authenticated
using (
  exists(
    select 1 from public.orders o
    where o.id=order_items.order_id
      and (
        o.assigned_rider_id=(select auth.uid())
        or (
          o.status='ready_for_pickup'
          and o.assigned_rider_id is null
          and o.campus_id in (
            select rp.campus_id from public.rider_profiles rp
            where rp.user_id=(select auth.uid()) and rp.status='approved'
          )
        )
      )
  )
  and private.is_current_user_active()
  and private.has_approved_role('rider'::public.univery_role)
);

create or replace function private.partner_order_action(p_order_id uuid,p_action text)
returns public.orders
language plpgsql
security definer
set search_path to 'pg_catalog','public','private'
as $function$
declare
  v_order public.orders;
  v_user uuid:=auth.uid();
  v_business uuid;
  v_from_status text;
  v_from_payment text;
  v_from_rider uuid;
  v_rider_campus uuid;
  v_item record;
begin
  if v_user is null or not private.is_current_user_active() then raise exception 'Sign in to continue'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  v_from_status:=v_order.status;
  v_from_payment:=v_order.payment_status;
  v_from_rider:=v_order.assigned_rider_id;

  if p_action in ('accept','preparing','ready','reject') then
    select id into v_business from public.merchant_businesses
    where id=v_order.business_id and owner_id=v_user and status='approved';
    if v_business is null or not private.has_approved_role('merchant'::public.univery_role) then
      raise exception 'Approved merchant access required';
    end if;
    if p_action='reject' then
      if v_order.status<>'placed' or v_order.payment_status not in ('pending','failed') then
        raise exception 'Rejecting a paid order requires a refund workflow; rejection is unavailable';
      end if;
      for v_item in select product_id,business_id,quantity from public.order_items where order_id=p_order_id order by product_id loop
        update public.product_inventory set reserved=reserved-v_item.quantity
        where product_id=v_item.product_id and business_id=v_item.business_id and reserved>=v_item.quantity;
        if not found then raise exception 'Inventory reservation integrity check failed'; end if;
      end loop;
      update public.orders set status='rejected',updated_at=pg_catalog.statement_timestamp() where id=p_order_id returning * into v_order;
    else
      if v_order.payment_status<>'paid' then raise exception 'Order must be paid before merchant fulfillment'; end if;
      if p_action='accept' and v_order.status in ('placed','merchant_accepted') then
        update public.orders set status='merchant_accepted',updated_at=pg_catalog.statement_timestamp() where id=p_order_id returning * into v_order;
      elsif p_action='preparing' and v_order.status in ('merchant_accepted','preparing') then
        update public.orders set status='preparing',updated_at=pg_catalog.statement_timestamp() where id=p_order_id returning * into v_order;
      elsif p_action='ready' and v_order.status in ('preparing','ready_for_pickup') then
        update public.orders set status='ready_for_pickup',updated_at=pg_catalog.statement_timestamp() where id=p_order_id returning * into v_order;
      else raise exception 'This order cannot be moved to that stage'; end if;
    end if;
  elsif p_action in ('claim','picked_up','delivered') then
    if not private.has_approved_role('rider'::public.univery_role) then raise exception 'Approved rider access required'; end if;
    if v_order.payment_status<>'paid' then raise exception 'Order must be paid before delivery'; end if;
    if p_action='claim' then
      select campus_id into v_rider_campus from public.rider_profiles
      where user_id=v_user and status='approved';
      if not found then raise exception 'Approved rider profile required'; end if;
      if v_rider_campus is distinct from v_order.campus_id then raise exception 'Rider and order must be from the same campus'; end if;
    end if;
    if p_action='claim' and v_order.status='ready_for_pickup' and v_order.assigned_rider_id is null then
      update public.orders set assigned_rider_id=v_user,status='rider_assigned',updated_at=pg_catalog.statement_timestamp() where id=p_order_id returning * into v_order;
    elsif p_action='picked_up' and v_order.assigned_rider_id=v_user and v_order.status in ('rider_assigned','picked_up') then
      update public.orders set status='picked_up',updated_at=pg_catalog.statement_timestamp() where id=p_order_id returning * into v_order;
    elsif p_action='delivered' and v_order.assigned_rider_id=v_user and v_order.status in ('picked_up','in_transit','arriving') then
      update public.orders set status='delivered',updated_at=pg_catalog.statement_timestamp() where id=p_order_id returning * into v_order;
    else raise exception 'This delivery action is not allowed'; end if;
  else raise exception 'Unknown order action'; end if;

  insert into public.order_events(order_id,actor_id,from_status,to_status,from_payment_status,to_payment_status)
  values(p_order_id,v_user,v_from_status,v_order.status,v_from_payment,v_order.payment_status);
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values(v_user,'order.partner_action.'||p_action,'orders',p_order_id::text,
    jsonb_build_object('status',v_from_status,'payment_status',v_from_payment,'assigned_rider_id',v_from_rider),
    jsonb_build_object('status',v_order.status,'payment_status',v_order.payment_status,'assigned_rider_id',v_order.assigned_rider_id));
  return v_order;
end;
$function$;
