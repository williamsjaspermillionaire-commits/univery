-- UNIVERY Connect: secure order-linked conversations shared by customers, merchants and assigned riders.
create table if not exists public.chat_conversations (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references public.orders(id) on delete cascade,
 campus_id uuid references public.campuses(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.chat_participants (
 conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 participant_role text not null check (participant_role in ('customer','merchant','rider')),
 last_read_at timestamptz,
 joined_at timestamptz not null default now(),
 primary key (conversation_id,user_id)
);
create table if not exists public.chat_messages (
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 body text not null check (char_length(body) between 1 and 4000),
 created_at timestamptz not null default now()
);
create index if not exists chat_participants_user_idx on public.chat_participants(user_id,conversation_id);
create index if not exists chat_messages_conversation_created_idx on public.chat_messages(conversation_id,created_at);
alter table public.chat_conversations enable row level security;
alter table public.chat_participants enable row level security;
alter table public.chat_messages enable row level security;
grant select on public.chat_conversations,public.chat_participants,public.chat_messages to authenticated;
grant insert on public.chat_messages to authenticated;
grant update(last_read_at) on public.chat_participants to authenticated;

create or replace function private.is_chat_participant(p_conversation_id uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,private
as $$
 select exists(select 1 from public.chat_participants p where p.conversation_id=p_conversation_id and p.user_id=(select auth.uid()));
$$;
revoke all on function private.is_chat_participant(uuid) from public,anon;
grant execute on function private.is_chat_participant(uuid) to authenticated;

drop policy if exists chat_conversations_participant_read on public.chat_conversations;
create policy chat_conversations_participant_read on public.chat_conversations for select to authenticated
using ((select private.is_chat_participant(id)));
drop policy if exists chat_participants_member_read on public.chat_participants;
create policy chat_participants_member_read on public.chat_participants for select to authenticated
using ((select private.is_chat_participant(conversation_id)));
drop policy if exists chat_participants_update_own_read_marker on public.chat_participants;
create policy chat_participants_update_own_read_marker on public.chat_participants for update to authenticated
using (user_id=(select auth.uid()) and (select private.is_chat_participant(conversation_id)))
with check (user_id=(select auth.uid()) and (select private.is_chat_participant(conversation_id)));
drop policy if exists chat_messages_member_read on public.chat_messages;
create policy chat_messages_member_read on public.chat_messages for select to authenticated
using ((select private.is_chat_participant(conversation_id)));
drop policy if exists chat_messages_member_send on public.chat_messages;
create policy chat_messages_member_send on public.chat_messages for insert to authenticated
with check (sender_id=(select auth.uid()) and (select private.is_chat_participant(conversation_id)));

create or replace function private.ensure_order_chat()
returns trigger language plpgsql security definer
set search_path=pg_catalog,public,private
as $$
declare v_conversation_id uuid; v_merchant_owner uuid;
begin
 if tg_op='INSERT' then
   insert into public.chat_conversations(order_id,campus_id) values(new.id,new.campus_id)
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
drop trigger if exists ensure_order_chat_after_insert on public.orders;
create trigger ensure_order_chat_after_insert after insert on public.orders for each row execute function private.ensure_order_chat();
drop trigger if exists ensure_order_chat_after_rider_assignment on public.orders;
create trigger ensure_order_chat_after_rider_assignment after update of assigned_rider_id on public.orders for each row execute function private.ensure_order_chat();

create or replace function private.touch_chat_conversation()
returns trigger language plpgsql security definer
set search_path=pg_catalog,public,private
as $$
begin
 update public.chat_conversations set updated_at=new.created_at where id=new.conversation_id;
 return new;
end;
$$;
revoke all on function private.touch_chat_conversation() from public,anon,authenticated;
drop trigger if exists touch_chat_conversation_after_message on public.chat_messages;
create trigger touch_chat_conversation_after_message after insert on public.chat_messages for each row execute function private.touch_chat_conversation();

do $$ begin
 alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null; when undefined_object then null;
end $$;

-- Customer-to-merchant direct conversations (campus-scoped and created from an approved store page).
alter table public.chat_conversations alter column order_id drop not null;
alter table public.chat_conversations add column if not exists business_id uuid references public.merchant_businesses(id) on delete cascade;
alter table public.chat_conversations add column if not exists created_by uuid references auth.users(id) on delete cascade;
do $$ begin
 alter table public.chat_conversations add constraint chat_conversations_context_check
 check ((order_id is not null and business_id is null and created_by is null) or (order_id is null and business_id is not null and created_by is not null));
exception when duplicate_object then null;
end $$;
create unique index if not exists chat_direct_business_customer_unique on public.chat_conversations(created_by,business_id) where order_id is null;
grant insert on public.chat_conversations to authenticated;
create or replace function private.can_start_merchant_chat(p_business_id uuid,p_campus_id uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,private
as $$
 select exists(
  select 1 from public.profiles p
  join public.merchant_businesses b on b.campus_id=p.campus_id
  where p.id=(select auth.uid()) and p.campus_id=p_campus_id
    and b.id=p_business_id and b.campus_id=p_campus_id and b.status='approved'
    and (select private.is_current_user_active())
    and (select private.has_approved_role('customer'::public.univery_role))
 );
$$;
revoke all on function private.can_start_merchant_chat(uuid,uuid) from public,anon;
grant execute on function private.can_start_merchant_chat(uuid,uuid) to authenticated;
drop policy if exists chat_customer_start_merchant on public.chat_conversations;
create policy chat_customer_start_merchant on public.chat_conversations for insert to authenticated
with check (order_id is null and created_by=(select auth.uid()) and business_id is not null
 and (select private.can_start_merchant_chat(business_id,campus_id)));
create or replace function private.ensure_direct_chat_participants()
returns trigger language plpgsql security definer
set search_path=pg_catalog,public,private
as $$
declare v_owner_id uuid;
begin
 if new.order_id is null and new.business_id is not null then
  select owner_id into v_owner_id from public.merchant_businesses where id=new.business_id;
  insert into public.chat_participants(conversation_id,user_id,participant_role)
  values(new.id,new.created_by,'customer') on conflict do nothing;
  if v_owner_id is not null then
   insert into public.chat_participants(conversation_id,user_id,participant_role)
   values(new.id,v_owner_id,'merchant') on conflict do nothing;
  end if;
 end if;
 return new;
end;
$$;
revoke all on function private.ensure_direct_chat_participants() from public,anon,authenticated;
drop trigger if exists ensure_direct_chat_participants_after_insert on public.chat_conversations;
create trigger ensure_direct_chat_participants_after_insert after insert on public.chat_conversations for each row execute function private.ensure_direct_chat_participants();
