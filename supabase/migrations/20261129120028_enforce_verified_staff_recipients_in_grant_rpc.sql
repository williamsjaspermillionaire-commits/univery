create or replace function public.admin_set_staff_permission(p_user_id uuid,p_permission text)
returns void
language plpgsql security definer set search_path to ''
as $function$
declare v_before text[];
begin
  if not private.is_univery_owner() or not private.is_current_user_active() or not private.has_approved_role('admin'::public.univery_role) then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  if p_user_id is null or p_user_id=(select auth.uid()) then raise exception 'Select a different existing user'; end if;
  if p_permission not in ('orders','live_deliveries','finance','influencers','analytics','support','fraud','applications','merchants','customers','products','campuses','universities','referrals','audit','settings') then
    raise exception 'Invalid staff permission';
  end if;
  if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=p_user_id and u.email_confirmed_at is not null and p.suspended_at is null) then
    raise exception 'Staff recipients must have a verified, active UNIVERY account';
  end if;
  select array_agg(permission order by permission) into v_before from public.admin_staff_permissions where user_id=p_user_id;
  insert into public.user_roles(user_id,role,status,approved_by,approved_at)
  values(p_user_id,'admin'::public.univery_role,'approved',(select auth.uid()),pg_catalog.statement_timestamp())
  on conflict(user_id,role) do update set status='approved',approved_by=(select auth.uid()),approved_at=pg_catalog.statement_timestamp();
  delete from public.admin_staff_permissions where user_id=p_user_id;
  insert into public.admin_staff_permissions(user_id,permission,granted_by)
  values(p_user_id,p_permission,(select auth.uid()));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'admin.staff_permission_granted','admin_staff_permissions',p_user_id::text,
    jsonb_build_object('permissions',coalesce(v_before,'{}'::text[])),
    jsonb_build_object('permission',p_permission,'role_status','approved'));
end;$function$;

revoke all on function public.admin_set_staff_permission(uuid,text) from public,anon;
grant execute on function public.admin_set_staff_permission(uuid,text) to authenticated;
