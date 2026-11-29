drop policy products_owner_update on public.products;

create or replace function public.merchant_set_product_availability(p_product_id uuid,p_is_available boolean)
returns void
language plpgsql security definer set search_path to ''
as $function$
declare v_business uuid;v_before boolean;v_reserved integer;v_on_hand integer;v_category uuid;
begin
  if not private.is_current_user_active() or not private.has_approved_role('merchant'::public.univery_role) then
    raise exception 'Approved merchant access required' using errcode='42501';
  end if;
  if p_product_id is null or p_is_available is null then raise exception 'Product and availability required'; end if;
  select p.business_id,p.is_available,p.category_id,i.on_hand,i.reserved
  into v_business,v_before,v_category,v_on_hand,v_reserved
  from public.products p join public.product_inventory i on i.product_id=p.id
  where p.id=p_product_id for update of p,i;
  if not found then raise exception 'Product or inventory not found'; end if;
  if not exists(select 1 from public.merchant_businesses b where b.id=v_business and b.owner_id=(select auth.uid()) and b.status='approved') then
    raise exception 'You do not own an approved store for this product' using errcode='42501';
  end if;
  if p_is_available and (v_on_hand<=v_reserved or (v_category is not null and not exists(select 1 from public.product_categories c where c.id=v_category and c.business_id=v_business and c.is_active))) then
    raise exception 'Availability requires stock and an active category';
  end if;
  if v_before=p_is_available then return; end if;
  update public.products set is_available=p_is_available,updated_at=pg_catalog.statement_timestamp() where id=p_product_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),case when p_is_available then 'merchant.product_enabled' else 'merchant.product_hidden' end,
    'products',p_product_id::text,jsonb_build_object('is_available',v_before),jsonb_build_object('is_available',p_is_available));
end;$function$;

revoke all on function public.merchant_set_product_availability(uuid,boolean) from public,anon;
grant execute on function public.merchant_set_product_availability(uuid,boolean) to authenticated;
