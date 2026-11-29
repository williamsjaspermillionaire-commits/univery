create or replace function public.merchant_advance_order(p_order_id uuid,p_next_status text)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_order public.orders%rowtype;
begin
  if not private.is_current_user_active()
    or not private.has_approved_role('merchant'::public.univery_role) then
    raise exception 'Approved merchant access required' using errcode='42501';
  end if;
  select o.* into v_order
  from public.orders o
  join public.merchant_businesses b on b.id=o.business_id
  where o.id=p_order_id and b.owner_id=(select auth.uid()) and b.status='approved'
  for update of o;
  if not found then raise exception 'Order not found for your approved business'; end if;
  if v_order.payment_status<>'paid' then raise exception 'Order must be paid before merchant fulfillment'; end if;
  if not (
    (v_order.status='placed' and p_next_status='merchant_accepted')
    or (v_order.status='merchant_accepted' and p_next_status='preparing')
    or (v_order.status='preparing' and p_next_status='ready_for_pickup')
  ) then raise exception 'That merchant order transition is not allowed'; end if;

  update public.orders set status=p_next_status,updated_at=pg_catalog.statement_timestamp() where id=p_order_id;
  insert into public.order_events(order_id,actor_id,from_status,to_status,from_payment_status,to_payment_status)
  values(p_order_id,(select auth.uid()),v_order.status,p_next_status,v_order.payment_status,v_order.payment_status);
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'order.merchant_status_changed','orders',p_order_id::text,
    jsonb_build_object('status',v_order.status,'payment_status',v_order.payment_status),
    jsonb_build_object('status',p_next_status,'payment_status',v_order.payment_status));
end;
$function$;
