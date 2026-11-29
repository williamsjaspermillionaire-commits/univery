create or replace function public.admin_create_fraud_flag(
  p_user_id uuid,
  p_order_id uuid,
  p_severity text,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_flag_id uuid;
  v_order_customer uuid;
begin
  if not private.has_admin_permission('fraud') then
    raise exception 'Fraud review permission required' using errcode = '42501';
  end if;
  if p_severity not in ('low','medium','high','critical') then
    raise exception 'Invalid risk severity';
  end if;
  if p_reason is null or pg_catalog.length(pg_catalog.btrim(p_reason))=0 or pg_catalog.length(p_reason)>500 then
    raise exception 'A reason up to 500 characters is required';
  end if;
  if p_user_id is not null and not exists(select 1 from public.profiles p where p.id=p_user_id) then
    raise exception 'User profile not found';
  end if;
  if p_order_id is not null then
    select o.customer_id into v_order_customer from public.orders o where o.id=p_order_id;
    if not found then
      raise exception 'Order not found';
    end if;
    if p_user_id is not null and p_user_id<>v_order_customer then
      raise exception 'The selected order does not belong to this customer';
    end if;
    if p_user_id is null then
      p_user_id:=v_order_customer;
    end if;
  end if;

  insert into public.admin_fraud_flags(user_id,order_id,severity,reason,status,created_by)
  values(p_user_id,p_order_id,p_severity,pg_catalog.btrim(p_reason),'open',(select auth.uid()))
  returning id into v_flag_id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,after_state)
  values((select auth.uid()),'fraud.flag_created','admin_fraud_flags',v_flag_id::text,
    jsonb_build_object('user_id',p_user_id,'order_id',p_order_id,'severity',p_severity,'status','open','reason',p_reason));
  return v_flag_id;
end;
$function$;
