drop policy admin_fraud_access on public.admin_fraud_flags;
create policy admin_fraud_read
on public.admin_fraud_flags
for select
to authenticated
using (private.has_admin_permission('fraud'));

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
begin
  if not private.has_admin_permission('fraud') then
    raise exception 'Fraud review permission required' using errcode = '42501';
  end if;
  if p_severity not in ('low','medium','high','critical') then
    raise exception 'Invalid risk severity';
  end if;
  if p_reason is null or pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 or pg_catalog.length(p_reason) > 500 then
    raise exception 'A reason up to 500 characters is required';
  end if;
  if p_user_id is not null and not exists(select 1 from public.profiles p where p.id=p_user_id) then
    raise exception 'User profile not found';
  end if;
  if p_order_id is not null and not exists(select 1 from public.orders o where o.id=p_order_id) then
    raise exception 'Order not found';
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

create or replace function public.admin_update_fraud_flag_status(
  p_flag_id uuid,
  p_next_status text,
  p_review_notes text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_flag public.admin_fraud_flags%rowtype;
begin
  if not private.has_admin_permission('fraud') then
    raise exception 'Fraud review permission required' using errcode = '42501';
  end if;
  if p_review_notes is not null and pg_catalog.length(p_review_notes) > 1200 then
    raise exception 'Review notes are too long';
  end if;
  select * into v_flag from public.admin_fraud_flags
  where id=p_flag_id for update;
  if not found then
    raise exception 'Risk flag not found';
  end if;
  if not (
    (v_flag.status='open' and p_next_status in ('reviewing','cleared','confirmed'))
    or (v_flag.status='reviewing' and p_next_status in ('open','cleared','confirmed'))
  ) then
    raise exception 'Invalid risk flag status transition';
  end if;

  update public.admin_fraud_flags
  set status=p_next_status,
      review_notes=p_review_notes,
      reviewed_by=(select auth.uid()),
      updated_at=pg_catalog.statement_timestamp()
  where id=p_flag_id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'fraud.flag_reviewed','admin_fraud_flags',p_flag_id::text,
    jsonb_build_object('status',v_flag.status,'severity',v_flag.severity),
    jsonb_build_object('status',p_next_status,'review_notes',p_review_notes));
end;
$function$;

revoke all on function public.admin_create_fraud_flag(uuid,uuid,text,text) from public, anon;
grant execute on function public.admin_create_fraud_flag(uuid,uuid,text,text) to authenticated;
revoke all on function public.admin_update_fraud_flag_status(uuid,text,text) from public, anon;
grant execute on function public.admin_update_fraud_flag_status(uuid,text,text) to authenticated;
