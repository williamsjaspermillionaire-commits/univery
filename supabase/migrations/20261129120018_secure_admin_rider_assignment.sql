drop policy orders_admin_update on public.orders;

create or replace function public.admin_assign_rider_to_order(
  p_order_id uuid,
  p_rider_id uuid
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_order public.orders%rowtype;
  v_rider_campus uuid;
  v_old_rider uuid;
  v_next_status text;
begin
  if not private.has_admin_permission('orders') then
    raise exception 'Order management permission required' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then
    raise exception 'Order not found';
  end if;
  if v_order.status not in ('ready_for_pickup','rider_assigned') then
    raise exception 'Rider assignment is only allowed before pickup';
  end if;

  v_old_rider:=v_order.assigned_rider_id;
  if p_rider_id is not null then
    select rp.campus_id into v_rider_campus
    from public.rider_profiles rp
    join public.user_roles ur on ur.user_id=rp.user_id and ur.role='rider'::public.univery_role and ur.status='approved'
    where rp.user_id=p_rider_id and rp.status='approved';
    if not found then
      raise exception 'Rider must have an approved role and rider profile';
    end if;
    if v_rider_campus<>v_order.campus_id then
      raise exception 'Rider and order must belong to the same campus';
    end if;
    v_next_status:='rider_assigned';
  else
    if v_order.status<>'rider_assigned' or v_old_rider is null then
      raise exception 'This order has no assignment to clear';
    end if;
    v_next_status:='ready_for_pickup';
  end if;

  if v_old_rider is not distinct from p_rider_id and v_order.status=v_next_status then
    return;
  end if;
  update public.orders
  set assigned_rider_id=p_rider_id,
      status=v_next_status,
      updated_at=pg_catalog.statement_timestamp()
  where id=p_order_id;

  insert into public.order_events(order_id,actor_id,from_status,to_status,from_payment_status,to_payment_status)
  values(p_order_id,(select auth.uid()),v_order.status,v_next_status,v_order.payment_status,v_order.payment_status);

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'order.rider_assigned','orders',p_order_id::text,
    jsonb_build_object('assigned_rider_id',v_old_rider,'status',v_order.status),
    jsonb_build_object('assigned_rider_id',p_rider_id,'status',v_next_status));
end;
$function$;
revoke all on function public.admin_assign_rider_to_order(uuid,uuid) from public, anon;
grant execute on function public.admin_assign_rider_to_order(uuid,uuid) to authenticated;
