create or replace function public.merchant_list_inventory_history(p_business_id uuid)
returns table(id uuid,product_id uuid,product_name text,before_state jsonb,after_state jsonb,created_at timestamptz)
language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null or not private.is_current_user_active() or not private.has_approved_role('merchant'::public.univery_role) then raise exception 'Approved merchant access required' using errcode='42501'; end if;
 if not exists(select 1 from public.merchant_businesses b where b.id=p_business_id and b.owner_id=v_uid and b.status='approved') then raise exception 'Approved store ownership required' using errcode='42501'; end if;
 return query select a.id,p.id,p.name,a.before_state,a.after_state,a.created_at
 from public.audit_logs a join public.products p on p.id::text=a.entity_id and p.business_id=p_business_id
 where a.entity_type='product_inventory' and a.action='merchant.inventory_adjusted'
 order by a.created_at desc limit 100;
end $$;
revoke all on function public.merchant_list_inventory_history(uuid) from public,anon,authenticated;
grant execute on function public.merchant_list_inventory_history(uuid) to authenticated;