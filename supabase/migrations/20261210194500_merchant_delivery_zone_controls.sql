create or replace function private.is_address_in_merchant_delivery_zone(p_business_id uuid,p_latitude double precision,p_longitude double precision)
returns boolean language plpgsql stable security definer set search_path=''
as $$
declare v_has_zones boolean;
begin
 select exists(select 1 from public.merchant_delivery_zones z where z.business_id=p_business_id and z.is_active) into v_has_zones;
 if not v_has_zones then return true; end if;
 if p_latitude is null or p_longitude is null then return false; end if;
 return exists(
  select 1 from public.merchant_delivery_zones z
  where z.business_id=p_business_id and z.is_active
   and z.center_latitude is not null and z.center_longitude is not null
   and z.radius_meters between 100 and 50000
   and 6371000 * 2 * asin(sqrt(
    power(sin(radians(p_latitude-z.center_latitude::double precision)/2),2)
    + cos(radians(z.center_latitude::double precision))*cos(radians(p_latitude))
    * power(sin(radians(p_longitude-z.center_longitude::double precision)/2),2)
   )) <= z.radius_meters
 );
end $$;
revoke all on function private.is_address_in_merchant_delivery_zone(uuid,double precision,double precision) from public,anon,authenticated;

create or replace function public.merchant_list_delivery_zones(p_business_id uuid)
returns table(id uuid,name text,center_latitude numeric,center_longitude numeric,radius_meters integer,is_active boolean,created_at timestamptz)
language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if not exists(select 1 from public.merchant_businesses b where b.id=p_business_id and b.owner_id=v_uid and b.status='approved') then raise exception 'Approved store ownership required' using errcode='42501'; end if;
 return query select z.id,z.name,z.center_latitude,z.center_longitude,z.radius_meters,z.is_active,z.created_at from public.merchant_delivery_zones z where z.business_id=p_business_id order by z.created_at desc;
end $$;
revoke all on function public.merchant_list_delivery_zones(uuid) from public,anon,authenticated;
grant execute on function public.merchant_list_delivery_zones(uuid) to authenticated;

create or replace function public.merchant_save_delivery_zone(p_zone_id uuid,p_business_id uuid,p_name text,p_latitude numeric,p_longitude numeric,p_radius_meters integer,p_is_active boolean)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_id uuid;
begin
 if v_uid is null or not private.is_current_user_active() or not private.has_approved_role('merchant'::public.univery_role) then raise exception 'Approved merchant access required' using errcode='42501'; end if;
 if p_name is null or length(btrim(p_name)) not between 2 and 100 then raise exception 'Zone name must be 2–100 characters'; end if;
 if p_latitude is null or p_longitude is null or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then raise exception 'Enter valid zone centre coordinates'; end if;
 if p_radius_meters is null or p_radius_meters not between 100 and 50000 then raise exception 'Radius must be between 100m and 50km'; end if;
 if p_is_active is null then raise exception 'Choose whether this zone is active'; end if;
 if not exists(select 1 from public.merchant_businesses b where b.id=p_business_id and b.owner_id=v_uid and b.status='approved') then raise exception 'Approved store ownership required' using errcode='42501'; end if;
 if p_zone_id is null then
  insert into public.merchant_delivery_zones(business_id,name,center_latitude,center_longitude,radius_meters,is_active,delivery_fee_kobo,minimum_order_kobo,estimated_minutes)
  values(p_business_id,btrim(p_name),p_latitude,p_longitude,p_radius_meters,p_is_active,0,0,20) returning id into v_id;
 else
  update public.merchant_delivery_zones set name=btrim(p_name),center_latitude=p_latitude,center_longitude=p_longitude,radius_meters=p_radius_meters,is_active=p_is_active,updated_at=pg_catalog.now()
  where id=p_zone_id and business_id=p_business_id returning id into v_id;
  if v_id is null then raise exception 'Delivery zone not found for your store' using errcode='42501'; end if;
 end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,after_state)
 values(v_uid,'merchant.delivery_zone_saved','merchant_delivery_zones',v_id::text,pg_catalog.jsonb_build_object('business_id',p_business_id,'name',btrim(p_name),'radius_meters',p_radius_meters,'is_active',p_is_active));
 return v_id;
end $$;
revoke all on function public.merchant_save_delivery_zone(uuid,uuid,text,numeric,numeric,integer,boolean) from public,anon,authenticated;
grant execute on function public.merchant_save_delivery_zone(uuid,uuid,text,numeric,numeric,integer,boolean) to authenticated;

create or replace function public.quote_delivery_for_cart(p_cart_id uuid,p_address_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_user_id uuid:=(select auth.uid()); v_cart public.shopping_carts%rowtype; v_business public.merchant_businesses%rowtype; v_address public.customer_addresses%rowtype;
begin
 if v_user_id is null or not private.is_current_user_active() or not private.has_approved_role('customer'::public.univery_role) then raise exception 'Active customer access required' using errcode='42501'; end if;
 select c.* into v_cart from public.shopping_carts c where c.id=p_cart_id and c.customer_id=v_user_id;
 if not found then raise exception 'Cart not found'; end if;
 select b.* into v_business from public.merchant_businesses b where b.id=v_cart.business_id and b.status='approved' and b.is_open;
 if not found then raise exception 'This business is not accepting orders'; end if;
 select a.* into v_address from public.customer_addresses a where a.id=p_address_id and a.customer_id=v_user_id and a.campus_id=v_business.campus_id;
 if not found then raise exception 'Choose a delivery address in this business campus'; end if;
 if not private.is_address_in_merchant_delivery_zone(v_business.id,v_address.latitude,v_address.longitude) then raise exception 'This delivery address is outside the store delivery area. Choose another address or contact the store.'; end if;
 return private.delivery_quote_for_points(v_business.latitude,v_business.longitude,v_business.location_accuracy_m,v_address.latitude,v_address.longitude,v_address.location_accuracy_m);
end $$;
revoke all on function public.quote_delivery_for_cart(uuid,uuid) from public,anon,authenticated;
grant execute on function public.quote_delivery_for_cart(uuid,uuid) to authenticated;

create or replace function public.create_order_from_cart(p_cart_id uuid,p_address_id uuid,p_customer_note text default null)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
 v_user_id uuid:=(select auth.uid()); v_cart public.shopping_carts%rowtype; v_business public.merchant_businesses%rowtype; v_address public.customer_addresses%rowtype;
 v_item record; v_order_id uuid:=pg_catalog.gen_random_uuid(); v_subtotal bigint:=0; v_delivery_quote jsonb; v_delivery_fee bigint; v_cart_item_count integer:=0; v_processed_item_count integer:=0;
begin
 if v_user_id is null or not private.is_current_user_active() or not private.has_approved_role('customer'::public.univery_role) then raise exception 'Active customer access required' using errcode='42501'; end if;
 if p_customer_note is not null and length(p_customer_note)>1000 then raise exception 'Customer note is too long'; end if;
 select c.* into v_cart from public.shopping_carts c where c.id=p_cart_id and c.customer_id=v_user_id for update;
 if not found then raise exception 'Cart not found'; end if;
 select b.* into v_business from public.merchant_businesses b where b.id=v_cart.business_id for share;
 if not found or v_business.status<>'approved' or not v_business.is_open then raise exception 'This business is not accepting orders'; end if;
 select a.* into v_address from public.customer_addresses a where a.id=p_address_id and a.customer_id=v_user_id and a.campus_id=v_business.campus_id for share;
 if not found then raise exception 'Choose a delivery address in this business campus'; end if;
 if not private.is_address_in_merchant_delivery_zone(v_business.id,v_address.latitude,v_address.longitude) then raise exception 'This delivery address is outside the store delivery area. Choose another address or contact the store.'; end if;
 v_delivery_quote:=private.delivery_quote_for_points(v_business.latitude,v_business.longitude,v_business.location_accuracy_m,v_address.latitude,v_address.longitude,v_address.location_accuracy_m);
 v_delivery_fee:=(v_delivery_quote->>'delivery_fee_kobo')::bigint;
 select count(*)::integer into v_cart_item_count from public.shopping_cart_items ci where ci.cart_id=v_cart.id;
 if v_cart_item_count=0 then raise exception 'Your cart is empty'; end if;
 for v_item in
  select ci.product_id,ci.quantity,p.name as product_name,p.sku,p.image_path,p.price_kobo,p.is_available,inv.on_hand,inv.reserved
  from public.shopping_cart_items ci join public.products p on p.id=ci.product_id and p.business_id=ci.business_id
  join public.product_inventory inv on inv.product_id=p.id and inv.business_id=p.business_id
  where ci.cart_id=v_cart.id and (p.category_id is null or exists(select 1 from public.product_categories cat where cat.id=p.category_id and cat.business_id=p.business_id and cat.is_active))
  order by ci.product_id for update of ci,p,inv
 loop
  v_processed_item_count:=v_processed_item_count+1;
  if not v_item.is_available then raise exception 'A product in this cart is no longer available'; end if;
  if v_item.on_hand-v_item.reserved<v_item.quantity then raise exception 'A product in this cart does not have enough stock'; end if;
  v_subtotal:=v_subtotal+(v_item.price_kobo*v_item.quantity);
  update public.product_inventory inv set reserved=inv.reserved+v_item.quantity where inv.product_id=v_item.product_id;
 end loop;
 if v_processed_item_count<>v_cart_item_count then raise exception 'A product in this cart is no longer available'; end if;
 insert into public.orders(id,customer_id,business_id,campus_id,delivery_address_id,delivery_address_snapshot,customer_note,status,payment_status,subtotal_kobo,delivery_fee_kobo)
 values(v_order_id,v_user_id,v_business.id,v_business.campus_id,v_address.id,pg_catalog.jsonb_build_object('label',v_address.label,'address_line1',v_address.address_line1,'address_line2',v_address.address_line2,'delivery_instructions',v_address.delivery_instructions,'campus_id',v_address.campus_id,'latitude',v_address.latitude,'longitude',v_address.longitude,'location_accuracy_m',v_address.location_accuracy_m),p_customer_note,'awaiting_payment','pending',v_subtotal,v_delivery_fee);
 insert into public.order_items(order_id,business_id,product_id,product_name,sku_snapshot,image_path_snapshot,quantity,unit_price_kobo)
 select v_order_id,ci.business_id,p.id,p.name,p.sku,p.image_path,ci.quantity,p.price_kobo from public.shopping_cart_items ci join public.products p on p.id=ci.product_id and p.business_id=ci.business_id where ci.cart_id=v_cart.id;
 delete from public.shopping_cart_items ci where ci.cart_id=v_cart.id;
 return v_order_id;
end $$;
revoke all on function public.create_order_from_cart(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.create_order_from_cart(uuid,uuid,text) to authenticated;