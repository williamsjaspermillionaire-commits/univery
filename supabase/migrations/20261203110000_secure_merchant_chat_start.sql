-- Create direct store conversations through a narrowly authorized RPC instead
-- of granting browser clients direct INSERT access to chat_conversations.
drop policy if exists chat_customer_start_merchant on public.chat_conversations;
revoke insert on table public.chat_conversations from authenticated;

create or replace function public.start_merchant_chat(p_business_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_campus_id uuid;
  v_conversation_id uuid;
begin
  if v_user_id is null
     or not private.is_current_user_active()
     or not private.has_approved_role('customer'::public.univery_role) then
    raise exception 'An active approved customer account is required'
      using errcode = '42501';
  end if;

  select p.campus_id
    into v_campus_id
    from public.profiles as p
    where p.id = v_user_id;

  if v_campus_id is null or not exists (
    select 1
      from public.merchant_businesses as b
      where b.id = p_business_id
        and b.campus_id = v_campus_id
        and b.status = 'approved'
  ) then
    raise exception 'This approved store is not available to your campus'
      using errcode = '42501';
  end if;

  insert into public.chat_conversations (
    order_id, business_id, created_by, campus_id, conversation_type
  )
  values (
    null, p_business_id, v_user_id, v_campus_id, 'merchant'
  )
  on conflict (created_by, business_id) where order_id is null
  do update set updated_at = pg_catalog.statement_timestamp()
  returning id into v_conversation_id;

  return v_conversation_id;
end;
$function$;

revoke all on function public.start_merchant_chat(uuid) from public, anon;
grant execute on function public.start_merchant_chat(uuid) to authenticated;

notify pgrst, 'reload schema';
