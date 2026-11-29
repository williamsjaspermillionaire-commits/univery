drop policy product_inventory_owner_update on public.product_inventory;

create or replace function public.merchant_set_product_stock(p_product_id uuid,p_on_hand integer)
returns void
language plpgsql security definer set search_path to ''
as $function$
declare v_business uuid;v_before integer;v_reserved integer;v_available boolean;
begin
  if not private.is_current_user_active() or not private.has_approved_role('merchant'::public.univery_role) then
    raise exception 'Approved merchant access required' using errcode='42501';
  end if;
  if p_product_id is null or p_on_hand is null or p_on_hand<0 or p_on_hand>1000000000 then raise exception 'Stock must be between 0 and 1,000,000,000'; end if;
  select i.business_id,i.on_hand,i.reserved,p.is_available into v_business,v_before,v_reserved,v_available
  from public.product_inventory i join public.products p on p.id=i.product_id
  where i.product_id=p_product_id for update of i,p;
  if not found then raise exception 'Inventory record not found'; end if;
  if not exists(select 1 from public.merchant_businesses b where b.id=v_business and b.owner_id=(select auth.uid()) and b.status='approved') then
    raise exception 'You do not own an approved store for this product' using errcode='42501';
  end if;
  if p_on_hand<v_reserved then raise exception 'Stock cannot be lower than reserved units'; end if;
  if v_before=p_on_hand then return; end if;
  update public.product_inventory set on_hand=p_on_hand,updated_at=pg_catalog.statement_timestamp() where product_id=p_product_id;
  if v_available and p_on_hand=v_reserved then update public.products set is_available=false,updated_at=pg_catalog.statement_timestamp() where id=p_product_id; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'merchant.inventory_adjusted','product_inventory',p_product_id::text,
    jsonb_build_object('on_hand',v_before,'reserved',v_reserved),
    jsonb_build_object('on_hand',p_on_hand,'reserved',v_reserved));
end;$function$;

revoke all on function public.merchant_set_product_stock(uuid,integer) from public,anon;
grant execute on function public.merchant_set_product_stock(uuid,integer) to authenticated;
