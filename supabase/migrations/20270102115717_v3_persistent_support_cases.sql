-- Preserve existing case/message records and internal staff notes.
-- Some connected projects already have this table outside repository migrations.
create table if not exists public.support_ticket_messages (
 id uuid primary key default gen_random_uuid(),
 ticket_id uuid not null references public.admin_support_tickets(id) on delete restrict,
 sender_id uuid not null references auth.users(id) on delete restrict,
 message text not null,
 is_internal boolean not null default false,
 attachment_paths text[] not null default '{}',
 created_at timestamptz not null default now()
);
alter table public.support_ticket_messages enable row level security;
revoke all on public.support_ticket_messages from public,anon,authenticated;
grant all on public.support_ticket_messages to service_role;
alter table public.support_ticket_messages add column if not exists client_request_id uuid;
alter table public.admin_support_tickets add column if not exists submission_request_id uuid;
create unique index support_case_submission_request_idx on public.admin_support_tickets(user_id,submission_request_id) where submission_request_id is not null;
create unique index support_message_request_idx on public.support_ticket_messages(sender_id,client_request_id) where client_request_id is not null;
create index if not exists support_messages_cursor_idx on public.support_ticket_messages(ticket_id,created_at desc,id desc);
create index if not exists support_cases_owner_cursor_idx on public.admin_support_tickets(user_id,created_at desc,id desc);

create function public.create_my_support_case(p_order_id uuid,p_category text,p_subject text,p_message text,p_request_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid();v_existing public.admin_support_tickets%rowtype;v_id uuid;
begin
 if v_uid is null or private.is_current_user_active() is not true then raise exception 'Active signed-in account required' using errcode='42501';end if;
 if p_request_id is null then raise exception 'Request identifier required' using errcode='22023';end if;
 -- Serialize this user's submissions so a lost acknowledgement can be retried safely.
 perform id from public.profiles where id=v_uid for update;
 select * into v_existing from public.admin_support_tickets where user_id=v_uid and submission_request_id=p_request_id;
 if found then
  if v_existing.order_id is distinct from p_order_id or v_existing.category is distinct from p_category or v_existing.subject is distinct from btrim(p_subject) or v_existing.message is distinct from btrim(p_message) then raise exception 'Request identifier already used for different details' using errcode='22023';end if;
  return v_existing.id;
 end if;
 -- Existing ownership, role approval, category and content validation remains authoritative.
 v_id:=public.submit_support_ticket(p_order_id,p_category,'normal',p_subject,p_message);
 update public.admin_support_tickets set submission_request_id=p_request_id where id=v_id;
 return v_id;
end $$;

create function public.get_my_support_cases(p_page integer default 1,p_filter text default 'all')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_result jsonb;
begin
 if auth.uid() is null or private.is_current_user_active() is not true then raise exception 'Active signed-in account required' using errcode='42501';end if;
 if p_page is null or p_page<1 or p_page>10000 or p_filter is null or p_filter not in('all','active','resolved') then raise exception 'Invalid support filters' using errcode='22023';end if;
 with selected as (
  select id,order_id,category,subject,status,created_at,updated_at from public.admin_support_tickets
  where user_id=auth.uid() and (p_filter='all' or p_filter='active' and status in('open','in_progress','waiting') or p_filter='resolved' and status in('resolved','closed'))
  order by created_at desc,id desc limit 11 offset (p_page-1)*10
 )select jsonb_build_object('page',p_page,'has_more',count(*)>10,'items',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc) from (select * from selected order by created_at desc,id desc limit 10)x),'[]'::jsonb)) into v_result from selected;
 return v_result;
end $$;

create function public.get_support_case_thread(p_ticket_id uuid,p_before_at timestamptz default null,p_before_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_ticket public.admin_support_tickets%rowtype;v_staff boolean;v_messages jsonb;v_more boolean;
begin
 if auth.uid() is null or private.is_current_user_active() is not true then raise exception 'Active signed-in account required' using errcode='42501';end if;
 v_staff:=private.has_admin_permission('support') is true;
 select * into v_ticket from public.admin_support_tickets where id=p_ticket_id and (user_id=auth.uid() or v_staff);
 if not found then raise exception 'Support case not found' using errcode='42501';end if;
 if (p_before_at is null)<>(p_before_id is null) then raise exception 'Invalid message cursor' using errcode='22023';end if;
 with selected as (
  select id,message,created_at,is_internal,case when sender_id=v_ticket.user_id then 'requester' else 'support' end author
  from public.support_ticket_messages where ticket_id=p_ticket_id and (v_staff or is_internal=false)
  and (p_before_at is null or (created_at,id)<(p_before_at,p_before_id))
  order by created_at desc,id desc limit 21
 ) select count(*)>20,coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at,x.id) from (select * from selected order by created_at desc,id desc limit 20)x),'[]'::jsonb) into v_more,v_messages from selected;
 -- Internal resolution/assignee/contact directory and attachments are never auto-published.
 return jsonb_build_object('ticket',jsonb_build_object('id',v_ticket.id,'order_id',v_ticket.order_id,'subject',v_ticket.subject,'message',v_ticket.message,'status',v_ticket.status,'created_at',v_ticket.created_at,'updated_at',v_ticket.updated_at),'messages',v_messages,'has_more',v_more,'can_write_internal',v_staff);
end $$;

create function public.post_support_case_message(p_ticket_id uuid,p_message text,p_request_id uuid,p_internal boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_ticket public.admin_support_tickets%rowtype;v_staff boolean;v_existing public.support_ticket_messages%rowtype;v_id uuid;v_uid uuid:=auth.uid();v_message text:=btrim(p_message);
begin
 if v_uid is null or private.is_current_user_active() is not true then raise exception 'Active signed-in account required' using errcode='42501';end if;
 v_staff:=private.has_admin_permission('support') is true;
 select * into v_ticket from public.admin_support_tickets where id=p_ticket_id and (user_id=v_uid or v_staff) for update;
 if not found then raise exception 'Support case not found' using errcode='42501';end if;
 if p_internal is null or (p_internal and not v_staff) then raise exception 'Internal notes require support permission' using errcode='42501';end if;
 if p_request_id is null or v_message is null or length(v_message) not between 1 and 4000 then raise exception 'A request identifier and 1–4,000 characters are required' using errcode='22023';end if;
 select * into v_existing from public.support_ticket_messages where sender_id=v_uid and client_request_id=p_request_id;
 if found then
  if v_existing.ticket_id<>p_ticket_id or v_existing.message<>v_message or v_existing.is_internal<>p_internal then raise exception 'Request identifier already used for different details' using errcode='22023';end if;
  return v_existing.id;
 end if;
 insert into public.support_ticket_messages(ticket_id,sender_id,message,is_internal,client_request_id)
 values(p_ticket_id,v_uid,v_message,p_internal,p_request_id) returning id into v_id;
 update public.admin_support_tickets set updated_at=now(),status=case when user_id=v_uid and status in('waiting','resolved','closed') then 'open' else status end where id=p_ticket_id;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,after_state) values(v_uid,'support.message_created','admin_support_tickets',p_ticket_id::text,jsonb_build_object('message_id',v_id,'is_internal',p_internal));
 if not p_internal and v_uid is distinct from v_ticket.user_id and v_ticket.user_id is not null then
  insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id) values(v_ticket.user_id,'Support replied','A reply is available in your support case. Open Help & support to read it.','chat_message','support_ticket',p_ticket_id);
 end if;
 return v_id;
end $$;

create function private.notify_support_case_status()returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status is distinct from old.status and new.user_id is not null and auth.uid() is distinct from new.user_id then
  insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)values(new.user_id,'Support case updated','Your support case status changed. Open Help & support for the latest update.','chat_message','support_ticket',new.id);
 end if;
 return new;
end $$;
revoke all on function private.notify_support_case_status() from public,anon,authenticated;
create trigger support_case_status_notification after update of status on public.admin_support_tickets for each row execute function private.notify_support_case_status();
revoke all on function public.create_my_support_case(uuid,text,text,text,uuid),public.get_my_support_cases(integer,text),public.get_support_case_thread(uuid,timestamptz,uuid),public.post_support_case_message(uuid,text,uuid,boolean) from public,anon;
grant execute on function public.create_my_support_case(uuid,text,text,text,uuid),public.get_my_support_cases(integer,text),public.get_support_case_thread(uuid,timestamptz,uuid),public.post_support_case_message(uuid,text,uuid,boolean) to authenticated;
