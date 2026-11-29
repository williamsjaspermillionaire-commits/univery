create or replace function public.admin_grant_staff_by_email(p_email text,p_permission text)
returns void
language plpgsql security definer set search_path to ''
as $function$
declare v_user_id uuid;v_email text;
begin
  if not private.is_univery_owner() or not private.is_current_user_active() or not private.has_approved_role('admin'::public.univery_role) then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  v_email=lower(pg_catalog.btrim(coalesce(p_email,'')));
  if v_email='' or pg_catalog.length(v_email)>320 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid account email';
  end if;
  select u.id into v_user_id from auth.users u join public.profiles p on p.id=u.id where lower(u.email)=v_email limit 1;
  if v_user_id is null then raise exception 'No existing UNIVERY account found for that email. The user must sign up first.'; end if;
  perform public.admin_set_staff_permission(v_user_id,p_permission);
end;$function$;

revoke all on function public.admin_grant_staff_by_email(text,text) from public,anon;
grant execute on function public.admin_grant_staff_by_email(text,text) to authenticated;
