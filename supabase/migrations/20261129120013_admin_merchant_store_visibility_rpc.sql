drop policy merchant_businesses_admin_update on public.merchant_businesses;

create or replace function public.admin_set_merchant_store_open(
  p_business_id uuid,
  p_is_open boolean
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_before boolean;
  v_status text;
begin
  if not private.has_admin_permission('merchants') then
    raise exception 'Merchant management permission required' using errcode = '42501';
  end if;
  if p_business_id is null or p_is_open is null then
    raise exception 'Business and visibility decision are required';
  end if;
  select is_open,status into v_before,v_status
  from public.merchant_businesses
  where id=p_business_id
  for update;
  if not found then raise exception 'Merchant business not found'; end if;
  if v_status<>'approved' and p_is_open then
    raise exception 'Only approved stores can be opened';
  end if;
  if v_before=p_is_open then return; end if;
  update public.merchant_businesses
  set is_open=p_is_open,updated_at=pg_catalog.statement_timestamp()
  where id=p_business_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),case when p_is_open then 'merchant.store_opened' else 'merchant.store_closed' end,
    'merchant_businesses',p_business_id::text,jsonb_build_object('is_open',v_before),
    jsonb_build_object('is_open',p_is_open));
end;
$function$;

revoke all on function public.admin_set_merchant_store_open(uuid,boolean) from public, anon;
grant execute on function public.admin_set_merchant_store_open(uuid,boolean) to authenticated;
