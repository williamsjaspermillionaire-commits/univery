drop policy admin_support_access on public.admin_support_tickets;
create policy admin_support_admin_read
on public.admin_support_tickets
for select
to authenticated
using (private.has_admin_permission('support'));

drop policy user_roles_support_admin_directory on public.user_roles;
create policy user_roles_support_admin_directory
on public.user_roles
for select
to authenticated
using (
  role = 'admin'::public.univery_role
  and private.has_admin_permission('support')
  and (
    exists (
      select 1 from auth.users u
      where u.id = user_roles.user_id
        and lower(coalesce(u.email,'')) = 'williamsjaspermillionaire@gmail.com'
    )
    or exists (
      select 1 from public.admin_staff_permissions sp
      where sp.user_id = user_roles.user_id
        and sp.permission in ('support','*')
    )
  )
);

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
  if p_order_id is not null and not exists(select 1 from public.orders o where o.id=p_order_id) then
    raise exception 'Order not found';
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

create or replace function public.admin_assign_support_ticket(
  p_ticket_id uuid,
  p_admin_id uuid
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_before uuid;
begin
  if not private.has_admin_permission('support') then
    raise exception 'Support permission required' using errcode = '42501';
  end if;
  if p_admin_id is not null and not exists (
    select 1 from public.user_roles ur
    where ur.user_id=p_admin_id and ur.role='admin'::public.univery_role and ur.status='approved'
      and (
        exists(select 1 from auth.users u where u.id=p_admin_id and lower(coalesce(u.email,''))='williamsjaspermillionaire@gmail.com')
        or exists(select 1 from public.admin_staff_permissions sp where sp.user_id=p_admin_id and sp.permission in ('support','*'))
      )
  ) then
    raise exception 'Assignee must be an approved admin with support permission';
  end if;
  select assigned_to into v_before from public.admin_support_tickets where id=p_ticket_id for update;
  if not found then
    raise exception 'Support ticket not found';
  end if;
  update public.admin_support_tickets
  set assigned_to=p_admin_id,updated_at=pg_catalog.statement_timestamp()
  where id=p_ticket_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'support.ticket_assigned','admin_support_tickets',p_ticket_id::text,
    jsonb_build_object('assigned_to',v_before),jsonb_build_object('assigned_to',p_admin_id));
end;
$function$;

create or replace function public.admin_update_support_ticket(
  p_ticket_id uuid,
  p_next_status text,
  p_resolution text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_ticket public.admin_support_tickets%rowtype;
begin
  if not private.has_admin_permission('support') then
    raise exception 'Support permission required' using errcode = '42501';
  end if;
  if p_resolution is not null and pg_catalog.length(p_resolution)>2000 then
    raise exception 'Resolution note is too long';
  end if;
  select * into v_ticket from public.admin_support_tickets where id=p_ticket_id for update;
  if not found then
    raise exception 'Support ticket not found';
  end if;
  if not (
    (v_ticket.status='open' and p_next_status in ('in_progress','waiting','resolved','closed'))
    or (v_ticket.status='in_progress' and p_next_status in ('open','waiting','resolved','closed'))
    or (v_ticket.status='waiting' and p_next_status in ('open','in_progress','resolved','closed'))
    or (v_ticket.status='resolved' and p_next_status in ('open','closed'))
    or (v_ticket.status='closed' and p_next_status='open')
  ) then
    raise exception 'Invalid support ticket status transition';
  end if;
  update public.admin_support_tickets
  set status=p_next_status,
      resolution=case when p_resolution is not null then p_resolution else resolution end,
      updated_at=pg_catalog.statement_timestamp()
  where id=p_ticket_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'support.ticket_status_changed','admin_support_tickets',p_ticket_id::text,
    jsonb_build_object('status',v_ticket.status,'resolution',v_ticket.resolution),
    jsonb_build_object('status',p_next_status,'resolution',coalesce(p_resolution,v_ticket.resolution)));
end;
$function$;

revoke all on function public.admin_create_support_ticket(uuid,uuid,text,text,text,text) from public, anon;
grant execute on function public.admin_create_support_ticket(uuid,uuid,text,text,text,text) to authenticated;
revoke all on function public.admin_assign_support_ticket(uuid,uuid) from public, anon;
grant execute on function public.admin_assign_support_ticket(uuid,uuid) to authenticated;
revoke all on function public.admin_update_support_ticket(uuid,text,text) from public, anon;
grant execute on function public.admin_update_support_ticket(uuid,text,text) to authenticated;
