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
  insert into public.chat_conversations(order_id,business_id,created_by,campus_id,conversation_type)
  values(null,null,v_user,v_campus,'support')
  on conflict (created_by) where conversation_type='support'
  do update set updated_at=pg_catalog.statement_timestamp()
  returning id into v_conversation;
  insert into public.chat_participants(conversation_id,user_id,participant_role)
  values(v_conversation,v_user,'customer') on conflict (conversation_id,user_id) do nothing;
  insert into public.chat_participants(conversation_id,user_id,participant_role)
  select v_conversation,ur.user_id,'admin'
  from public.user_roles ur
  join auth.users au on au.id=ur.user_id
  where ur.role='admin'::public.univery_role and ur.status='approved'
    and (
      pg_catalog.lower(coalesce(au.email,''))='williamsjaspermillionaire@gmail.com'
      or exists(select 1 from public.admin_staff_permissions sp where sp.user_id=ur.user_id and sp.permission in ('support','*'))
    )
  on conflict (conversation_id,user_id) do nothing;
  return v_conversation;
end;
$function$;
