create or replace function public.admin_create_support_ticket(
  p_user_id uuid,
  p_order_id uuid,
  p_category text,
  p_priority text,
  p_subject text,
  p_message text
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_ticket_id uuid;
  v_order_customer uuid;
begin
  if not private.has_admin_permission('support') then
    raise exception 'Support permission required' using errcode = '42501';
  end if;
  if p_category not in ('general','delivery','payment','merchant','rider') then
    raise exception 'Invalid support category';
  end if;
  if p_priority not in ('low','normal','high','urgent') then
    raise exception 'Invalid priority';
  end if;
  if p_subject is null or pg_catalog.length(pg_catalog.btrim(p_subject))=0 or pg_catalog.length(p_subject)>160 then
    raise exception 'Subject must be 1–160 characters';
  end if;
  if p_message is null or pg_catalog.length(pg_catalog.btrim(p_message))=0 or pg_catalog.length(p_message)>4000 then
    raise exception 'Issue details must be 1–4,000 characters';
  end if;
  if p_user_id is not null and not exists(select 1 from public.profiles p where p.id=p_user_id) then
    raise exception 'Customer profile not found';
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
  insert into public.admin_support_tickets(user_id,order_id,category,priority,subject,message,status)
  values(p_user_id,p_order_id,p_category,p_priority,pg_catalog.btrim(p_subject),pg_catalog.btrim(p_message),'open')
  returning id into v_ticket_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,after_state)
  values((select auth.uid()),'support.ticket_created','admin_support_tickets',v_ticket_id::text,
    jsonb_build_object('user_id',p_user_id,'order_id',p_order_id,'category',p_category,'priority',p_priority,'status','open'));
  return v_ticket_id;
end;
$function$;
