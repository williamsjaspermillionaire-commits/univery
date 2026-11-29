-- UNIVERY role-aware chat: customer support inbox + shared order group conversations.
alter table public.chat_conversations
  add column if not exists conversation_type text not null default 'order';

update public.chat_conversations
set conversation_type = case
  when order_id is not null then 'order'
  when business_id is not null then 'merchant'
  else conversation_type
end;

alter table public.chat_conversations
  drop constraint if exists chat_conversations_context_check;
alter table public.chat_conversations
  add constraint chat_conversations_context_check check (
    (conversation_type='order' and order_id is not null and business_id is null and created_by is null)
    or (conversation_type='merchant' and order_id is null and business_id is not null and created_by is not null)
    or (conversation_type='support' and order_id is null and business_id is null and created_by is not null)
  );

create unique index if not exists chat_customer_support_unique
  on public.chat_conversations(created_by)
  where conversation_type='support';

alter table public.chat_participants
  drop constraint if exists chat_participants_participant_role_check;
alter table public.chat_participants
  add constraint chat_participants_participant_role_check
  check (participant_role in ('customer','merchant','rider','admin'));

create or replace function private.is_chat_participant(p_conversation_id uuid)
returns boolean
language sql stable security definer
set search_path to ''
as $function$
  select
    exists (
      select 1
      from public.chat_participants p
      where p.conversation_id=p_conversation_id
        and p.user_id=(select auth.uid())
    )
    or (
      exists (
        select 1 from public.chat_conversations c
        where c.id=p_conversation_id and c.conversation_type='support'
      )
      and private.has_admin_permission('support')
    );
$function$;
revoke all on function private.is_chat_participant(uuid) from public,anon;
grant execute on function private.is_chat_participant(uuid) to authenticated;

create or replace function public.start_customer_support_chat()
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid := (select auth.uid());
  v_conversation uuid;
  v_campus uuid;
begin
  if v_user is null or not private.is_current_user_active()
     or not private.has_approved_role('customer'::public.univery_role) then
    raise exception 'An active approved customer account is required' using errcode='42501';
  end if;

  select p.campus_id into v_campus from public.profiles p where p.id=v_user;

  insert into public.chat_conversations(
    order_id,business_id,created_by,campus_id,conversation_type
  )
  values(null,null,v_user,v_campus,'support')
  on conflict (created_by) where conversation_type='support'
  do update set updated_at=pg_catalog.statement_timestamp()
  returning id into v_conversation;

  insert into public.chat_participants(conversation_id,user_id,participant_role)
  values(v_conversation,v_user,'customer')
  on conflict (conversation_id,user_id) do nothing;

  insert into public.chat_participants(conversation_id,user_id,participant_role)
  select v_conversation,ur.user_id,'admin'
  from public.user_roles ur
  join auth.users au on au.id=ur.user_id
  where ur.role='admin'::public.univery_role
    and ur.status='approved'
    and (
      pg_catalog.lower(pg_catalog.coalesce(au.email,''))='williamsjaspermillionaire@gmail.com'
      or exists (
        select 1 from public.admin_staff_permissions sp
        where sp.user_id=ur.user_id and sp.permission in ('support','*')
      )
    )
  on conflict (conversation_id,user_id) do nothing;

  return v_conversation;
end;
$function$;
revoke all on function public.start_customer_support_chat() from public,anon;
grant execute on function public.start_customer_support_chat() to authenticated;

create or replace function public.admin_join_support_chats()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare v_added integer;
begin
  if not private.has_admin_permission('support') then
    raise exception 'Support permission required' using errcode='42501';
  end if;
  insert into public.chat_participants(conversation_id,user_id,participant_role)
  select c.id,(select auth.uid()),'admin'
  from public.chat_conversations c
  where c.conversation_type='support'
  on conflict (conversation_id,user_id) do nothing;
  get diagnostics v_added = row_count;
  return v_added;
end;
$function$;
revoke all on function public.admin_join_support_chats() from public,anon;
grant execute on function public.admin_join_support_chats() to authenticated;

-- Ensure a rider assigned at order creation joins the same three-way order chat.
create or replace function private.ensure_order_chat()
returns trigger language plpgsql security definer
set search_path=pg_catalog,public,private
as $$
declare v_conversation_id uuid; v_merchant_owner uuid;
begin
 if tg_op='INSERT' then
   insert into public.chat_conversations(order_id,campus_id,conversation_type)
   values(new.id,new.campus_id,'order')
   on conflict(order_id) do update set updated_at=now() returning id into v_conversation_id;
   insert into public.chat_participants(conversation_id,user_id,participant_role)
   values(v_conversation_id,new.customer_id,'customer') on conflict do nothing;
   select owner_id into v_merchant_owner from public.merchant_businesses where id=new.business_id;
   if v_merchant_owner is not null then
     insert into public.chat_participants(conversation_id,user_id,participant_role)
     values(v_conversation_id,v_merchant_owner,'merchant') on conflict do nothing;
   end if;
   if new.assigned_rider_id is not null then
     insert into public.chat_participants(conversation_id,user_id,participant_role)
     values(v_conversation_id,new.assigned_rider_id,'rider') on conflict do nothing;
   end if;
   return new;
 end if;
 if new.assigned_rider_id is distinct from old.assigned_rider_id then
   select id into v_conversation_id from public.chat_conversations where order_id=new.id;
   if v_conversation_id is not null then
     if old.assigned_rider_id is not null then
       delete from public.chat_participants where conversation_id=v_conversation_id and user_id=old.assigned_rider_id and participant_role='rider';
     end if;
     if new.assigned_rider_id is not null then
       insert into public.chat_participants(conversation_id,user_id,participant_role)
       values(v_conversation_id,new.assigned_rider_id,'rider') on conflict do nothing;
     end if;
   end if;
 end if;
 return new;
end;
$$;
revoke all on function private.ensure_order_chat() from public,anon,authenticated;
