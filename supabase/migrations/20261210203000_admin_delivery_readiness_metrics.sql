create or replace function public.admin_get_delivery_readiness()
returns table(merchant_zone_count bigint,active_merchant_zone_count bigint,campus_zone_count bigint,active_campus_zone_count bigint,customer_address_count bigint)
language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_owner boolean; v_admin boolean;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select lower(coalesce(email,''))='williamsjaspermillionaire@gmail.com' into v_owner from auth.users where id=v_uid;
 select exists(select 1 from public.user_roles where user_id=v_uid and role='admin' and status='approved') into v_admin;
 if not coalesce(v_owner,false) and not coalesce(v_admin,false) then raise exception 'Admin access required' using errcode='42501'; end if;
 return query select
  (select count(*) from public.merchant_delivery_zones),
  (select count(*) from public.merchant_delivery_zones where is_active),
  (select count(*) from public.campus_delivery_zones),
  (select count(*) from public.campus_delivery_zones where status='active'),
  (select count(*) from public.customer_addresses);
end $$;
revoke all on function public.admin_get_delivery_readiness() from public,anon,authenticated;
grant execute on function public.admin_get_delivery_readiness() to authenticated;