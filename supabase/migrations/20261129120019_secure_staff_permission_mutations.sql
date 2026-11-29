drop policy admin_staff_permissions_owner on public.admin_staff_permissions;

create or replace function public.admin_set_staff_permission(p_user_id uuid,p_permission text)
returns void
language plpgsql security definer set search_path to ''
as $function$
declare
  v_before text[];
begin
  if not private.is_univery_owner() or not private.is_current_user_active() or not private.has_approved_role('admin'::public.univery_role) then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  if p_user_id is null or p_user_id=(select auth.uid()) then raise exception 'Select a different existing user'; end if;
  if p_permission not in ('orders','live_deliveries','finance','influencers','analytics','support','fraud','applications','merchants','customers','products','campuses','universities','referrals','audit','staff','settings') then
    raise exception 'Invalid staff permission';
  end if;
  if not exists(select 1 from public.profiles p where p.id=p_user_id) then raise exception 'User account does not exist'; end if;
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

create or replace function public.admin_revoke_staff(p_user_id uuid)
returns void
language plpgsql security definer set search_path to ''
as $function$
declare v_before text[];
begin
  if not private.is_univery_owner() or not private.is_current_user_active() or not private.has_approved_role('admin'::public.univery_role) then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  if p_user_id is null or p_user_id=(select auth.uid()) then raise exception 'You cannot revoke your own admin role'; end if;
  select array_agg(permission order by permission) into v_before from public.admin_staff_permissions where user_id=p_user_id;
  update public.user_roles set status='revoked',approved_by=(select auth.uid()),approved_at=pg_catalog.statement_timestamp()
  where user_id=p_user_id and role='admin'::public.univery_role;
  delete from public.admin_staff_permissions where user_id=p_user_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'admin.staff_access_revoked','user_roles',p_user_id::text,
    jsonb_build_object('permissions',coalesce(v_before,'{}'::text[]),'role_status','approved'),
    jsonb_build_object('permissions',array[]::text[],'role_status','revoked'));
end;$function$;

revoke all on function public.admin_set_staff_permission(uuid,text) from public,anon;
grant execute on function public.admin_set_staff_permission(uuid,text) to authenticated;
revoke all on function public.admin_revoke_staff(uuid) from public,anon;
grant execute on function public.admin_revoke_staff(uuid) to authenticated;
