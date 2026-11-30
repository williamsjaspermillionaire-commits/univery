create or replace function public.merchant_update_product(
  p_product_id uuid,
  p_name text,
  p_description text,
  p_price_kobo bigint
) returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_product public.products%rowtype;
  v_name text := trim(coalesce(p_name, ''));
  v_description text := nullif(trim(coalesce(p_description, '')), '');
  v_slug_base text;
begin
  if v_user_id is null or not private.is_current_user_active()
    or not private.has_approved_role('merchant'::public.univery_role) then
    raise exception 'Active approved merchant access required' using errcode = '42501';
  end if;
  if length(v_name) < 2 or length(v_name) > 160 then raise exception 'Product name must be 2–160 characters'; end if;
  if v_description is not null and length(v_description) > 3000 then raise exception 'Description is too long'; end if;
  if p_price_kobo is null or p_price_kobo < 1 or p_price_kobo > 1000000000000 then raise exception 'Invalid product price'; end if;

  select p.* into v_product
  from public.products p
  join public.merchant_businesses b on b.id = p.business_id
  where p.id = p_product_id and b.owner_id = v_user_id and b.status = 'approved'
  for update of p;
  if not found then raise exception 'Product not found for your approved store'; end if;

  v_slug_base := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
  if v_slug_base = '' then v_slug_base := 'product'; end if;
  update public.products
  set name = v_name,
      description = v_description,
      price_kobo = p_price_kobo,
      slug = left(v_slug_base, 130) || '-' || left(replace(v_product.id::text, '-', ''), 8)
  where id = v_product.id
  returning * into v_product;
  return v_product;
end;
$$;
revoke all on function public.merchant_update_product(uuid,text,text,bigint) from public, anon;
grant execute on function public.merchant_update_product(uuid,text,text,bigint) to authenticated;