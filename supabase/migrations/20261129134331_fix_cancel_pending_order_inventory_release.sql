create or replace function public.cancel_pending_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  if (select auth.uid()) is null
    or not private.is_current_user_active()
    or not private.has_approved_role('customer'::public.univery_role) then
    raise exception 'Active customer access required' using errcode = '42501';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
    and customer_id = (select auth.uid())
  for update;

  if not found
    or v_order.status <> 'awaiting_payment'
    or v_order.payment_status not in ('pending','failed') then
    raise exception 'Only your unpaid pending order can be cancelled';
  end if;

  -- The orders_apply_inventory_transition and orders_record_event triggers
  -- release reserved stock and write the order event exactly once.
  update public.orders
  set status = 'cancelled',
      updated_at = pg_catalog.statement_timestamp()
  where id = p_order_id;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    (select auth.uid()),
    'order.customer_cancelled',
    'orders',
    p_order_id::text,
    pg_catalog.jsonb_build_object('status', v_order.status, 'payment_status', v_order.payment_status),
    pg_catalog.jsonb_build_object('status', 'cancelled', 'payment_status', v_order.payment_status)
  );
end;
$$;
