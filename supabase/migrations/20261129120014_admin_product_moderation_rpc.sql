drop policy products_admin_update on public.products;

create or replace function public.admin_set_product_availability(
  p_product_id uuid,
  p_is_available boolean
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_before boolean;
  v_business_id uuid;
  v_category_id uuid;
begin
  if not private.has_admin_permission('products') then
    raise exception 'Product moderation permission required' using errcode = '42501';
  end if;
  if p_product_id is null or p_is_available is null then
    raise exception 'Product and moderation decision are required';
  end if;
  select is_available,business_id,category_id into v_before,v_business_id,v_category_id
  from public.products where id=p_product_id for update;
  if not found then raise exception 'Product not found'; end if;
  if v_before=p_is_available then return; end if;
  if p_is_available then
    if not exists(select 1 from public.merchant_businesses b
      where b.id=v_business_id and b.status='approved' and b.is_open) then
      raise exception 'Store must be approved and open before restoring products';
    end if;
    if v_category_id is not null and not exists(select 1 from public.product_categories c
      where c.id=v_category_id and c.business_id=v_business_id and c.is_active) then
      raise exception 'Product category must be active';
    end if;
    if not exists(select 1 from public.product_inventory i
      where i.product_id=p_product_id and i.business_id=v_business_id and i.on_hand>i.reserved) then
      raise exception 'Product must have available inventory before restoration';
    end if;
  end if;
  update public.products set is_available=p_is_available,updated_at=pg_catalog.statement_timestamp()
  where id=p_product_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),case when p_is_available then 'product.restored' else 'product.hidden' end,
    'products',p_product_id::text,jsonb_build_object('is_available',v_before),
    jsonb_build_object('is_available',p_is_available));
end;
$function$;

revoke all on function public.admin_set_product_availability(uuid,boolean) from public, anon;
grant execute on function public.admin_set_product_availability(uuid,boolean) to authenticated;
