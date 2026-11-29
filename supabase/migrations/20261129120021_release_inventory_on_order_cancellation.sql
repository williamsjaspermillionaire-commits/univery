create or replace function public.cancel_pending_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_order public.orders%rowtype;
  v_item record;
begin
  if (select auth.uid()) is null or not private.is_current_user_active()
    or not private.has_approved_role('customer'::public.univery_role) then
    raise exception 'Active customer access required' using errcode='42501';
  end if;
  select * into v_order from public.orders
  where id=p_order_id and customer_id=(select auth.uid())
  for update;
  if not found or v_order.status<>'awaiting_payment'
    or v_order.payment_status not in ('pending','failed') then
    raise exception 'Only your unpaid pending order can be cancelled';
  end if;

  for v_item in
    select product_id,business_id,quantity
    from public.order_items
    where order_id=p_order_id
    order by product_id
  loop
    update public.product_inventory
    set reserved=reserved-v_item.quantity
    where product_id=v_item.product_id
      and business_id=v_item.business_id
      and reserved>=v_item.quantity;
    if not found then
      raise exception 'Inventory reservation integrity check failed for order %',p_order_id;
    end if;
  end loop;

  update public.orders set status='cancelled',updated_at=pg_catalog.statement_timestamp()
  where id=p_order_id;
  insert into public.order_events(order_id,actor_id,from_status,to_status,from_payment_status,to_payment_status)
  values(p_order_id,(select auth.uid()),v_order.status,'cancelled',v_order.payment_status,v_order.payment_status);
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'order.customer_cancelled','orders',p_order_id::text,
    jsonb_build_object('status',v_order.status,'payment_status',v_order.payment_status),
    jsonb_build_object('status','cancelled','payment_status',v_order.payment_status));
end;
$function$;
