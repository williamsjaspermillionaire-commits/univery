drop policy user_roles_support_admin_directory on public.user_roles;
create or replace function public.admin_list_support_assignees()
returns table(user_id uuid, full_name text)
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not private.has_admin_permission('support') then
    raise exception 'Support permission required' using errcode = '42501';
  end if;
  return query
  select ur.user_id, coalesce(nullif(pg_catalog.btrim(p.full_name),''),'Admin')::text
  from public.user_roles ur
  left join public.profiles p on p.id=ur.user_id
  where ur.role='admin'::public.univery_role
    and ur.status='approved'
    and (
      exists(select 1 from auth.users u where u.id=ur.user_id and lower(coalesce(u.email,''))='williamsjaspermillionaire@gmail.com')
      or exists(select 1 from public.admin_staff_permissions sp where sp.user_id=ur.user_id and sp.permission in ('support','*'))
    )
  order by 2;
end;
$function$;
revoke all on function public.admin_list_support_assignees() from public, anon;
grant execute on function public.admin_list_support_assignees() to authenticated;
