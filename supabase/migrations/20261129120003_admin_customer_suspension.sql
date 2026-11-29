create or replace function public.admin_set_customer_suspension(
  p_user_id uuid,
  p_suspend boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_name text;
  v_before timestamptz;
begin
  if not private.has_admin_permission('customers') then
    raise exception 'Customer management permission required' using errcode = '42501';
  end if;
  if p_user_id is null or p_suspend is null then
    raise exception 'User and suspension decision are required';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'Administrators cannot suspend their own account' using errcode = '42501';
  end if;
  if p_note is not null and pg_catalog.length(p_note) > 500 then
    raise exception 'Suspension note is too long';
  end if;
  if exists (
    select 1 from public.user_roles ur
    where ur.user_id = p_user_id and ur.role = 'admin'::public.univery_role and ur.status = 'approved'
  ) then
    raise exception 'Use the staff access workflow to manage administrator accounts';
  end if;
  if not exists (
    select 1 from public.user_roles ur
    where ur.user_id = p_user_id and ur.role = 'customer'::public.univery_role and ur.status = 'approved'
  ) then
    raise exception 'Customer account not found';
  end if;

  select p.full_name, p.suspended_at into v_name, v_before
  from public.profiles p
  where p.id = p_user_id
  for update;
  if not found then
    raise exception 'Customer profile not found';
  end if;
  if (p_suspend and v_before is not null) or (not p_suspend and v_before is null) then
    raise exception 'Account already has the requested suspension state';
  end if;

  update public.profiles
  set suspended_at = case when p_suspend then pg_catalog.statement_timestamp() else null end,
      updated_at = pg_catalog.statement_timestamp()
  where id = p_user_id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values (
    (select auth.uid()),
    case when p_suspend then 'customer.suspended' else 'customer.unsuspended' end,
    'profile',
    p_user_id::text,
    jsonb_build_object('full_name',v_name,'suspended_at',v_before),
    jsonb_build_object('suspended',p_suspend,'note',p_note)
  );
end;
$function$;

revoke all on function public.admin_set_customer_suspension(uuid,boolean,text) from public, anon;
grant execute on function public.admin_set_customer_suspension(uuid,boolean,text) to authenticated;
