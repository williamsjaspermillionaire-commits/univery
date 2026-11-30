-- Keep merchant product-image changes behind the same active-account and approved-role
-- checks used by the rest of the merchant workspace.
create or replace function public.merchant_update_product_image(
  p_product_id uuid,
  p_image_url text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business_id uuid;
  v_owner_id uuid;
  v_status text;
  v_url text;
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null
    or not private.is_current_user_active()
    or not private.has_approved_role('merchant'::public.univery_role) then
    raise exception 'Active approved merchant access required' using errcode = '42501';
  end if;

  v_url := nullif(trim(p_image_url), '');
  if v_url is not null and (
    length(v_url) > 2048
    or not starts_with(v_url, 'https://res.cloudinary.com/')
    or position('/image/upload/' in v_url) = 0
    or v_url !~ '/univery/merchant-products/'
  ) then
    raise exception 'Invalid product image URL';
  end if;

  select p.business_id, b.owner_id, b.status
    into v_business_id, v_owner_id, v_status
  from public.products as p
  join public.merchant_businesses as b on b.id = p.business_id
  where p.id = p_product_id
  for update of p;

  if v_business_id is null then raise exception 'Product not found'; end if;
  if v_owner_id <> v_user_id then raise exception 'Not your product' using errcode = '42501'; end if;
  if v_status <> 'approved' then raise exception 'Merchant approval required' using errcode = '42501'; end if;
  if v_url is not null and position('/univery/merchant-products/' || v_business_id::text || '/' in v_url) = 0 then
    raise exception 'Image must belong to this merchant';
  end if;

  update public.products
  set image_path = v_url, updated_at = pg_catalog.statement_timestamp()
  where id = p_product_id and business_id = v_business_id;
end;
$$;

revoke all on function public.merchant_update_product_image(uuid, text) from public, anon;
grant execute on function public.merchant_update_product_image(uuid, text) to authenticated;
