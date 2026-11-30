create or replace function public.merchant_update_product_image(p_product_id uuid,p_image_url text)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare v_business_id uuid; v_owner_id uuid; v_status text; v_url text;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 v_url:=nullif(trim(p_image_url),'');
 if v_url is not null and (length(v_url)>2048 or not starts_with(v_url,'https://res.cloudinary.com/') or position('/image/upload/' in v_url)=0 or v_url !~ '/univery/merchant-products/') then
  raise exception 'Invalid product image URL';
 end if;
 select p.business_id,b.owner_id,b.status into v_business_id,v_owner_id,v_status
 from public.products p join public.merchant_businesses b on b.id=p.business_id
 where p.id=p_product_id;
 if v_business_id is null then raise exception 'Product not found'; end if;
 if v_owner_id<>auth.uid() then raise exception 'Not your product'; end if;
 if v_status<>'approved' then raise exception 'Merchant approval required'; end if;
 if v_url is not null and position('/univery/merchant-products/'||v_business_id::text||'/' in v_url)=0 then raise exception 'Image must belong to this merchant'; end if;
 update public.products set image_path=v_url,updated_at=now() where id=p_product_id;
end;
$$;
revoke all on function public.merchant_update_product_image(uuid,text) from public,anon;
grant execute on function public.merchant_update_product_image(uuid,text) to authenticated;
