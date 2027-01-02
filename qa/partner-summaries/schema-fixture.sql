-- SYNTHETIC ONLY: runner confines this reset to its dedicated no-network container.
drop schema if exists public cascade;
drop schema if exists auth cascade;
drop schema if exists private cascade;
create schema public;
create schema auth;
create schema private;
do $$ begin if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;
if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;end $$;
grant usage on schema public,auth,private to authenticated,anon;
create type public.univery_role as enum('customer','merchant','rider','admin','influencer');
create table public.profiles(id uuid primary key,active boolean default true);
create table public.user_roles(user_id uuid,role public.univery_role,status text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function private.is_current_user_active() returns boolean language sql stable security definer set search_path='' as $$ select coalesce((select active from public.profiles where id=auth.uid()),false) $$;
create function private.has_approved_role(p_role public.univery_role) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.user_roles where user_id=auth.uid() and role=p_role and status='approved') $$;
revoke all on function private.is_current_user_active(),private.has_approved_role(public.univery_role) from public;
grant execute on function private.is_current_user_active(),private.has_approved_role(public.univery_role) to authenticated;
create table public.merchant_businesses(id uuid primary key,owner_id uuid,status text);
create table public.products(id uuid primary key,business_id uuid,name text,is_available boolean);
create table public.product_inventory(product_id uuid primary key,business_id uuid,on_hand integer,reserved integer);
create table public.orders(id uuid primary key,business_id uuid,assigned_rider_id uuid,status text,payment_status text,subtotal_kobo bigint,delivery_fee_kobo bigint,created_at timestamptz,updated_at timestamptz,
 merchant_commission_kobo bigint generated always as (round(subtotal_kobo::numeric*10/100)::bigint) stored,
 merchant_net_kobo bigint generated always as (subtotal_kobo-round(subtotal_kobo::numeric*10/100)::bigint) stored);
create table public.order_items(id uuid primary key,order_id uuid,business_id uuid,product_id uuid,product_name text,quantity integer,line_total_kobo bigint);
alter table public.merchant_businesses enable row level security;
alter table public.products enable row level security;
alter table public.product_inventory enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
grant select on public.merchant_businesses,public.products,public.product_inventory,public.orders,public.order_items to authenticated;
create policy own_store on public.merchant_businesses for select to authenticated using(owner_id=auth.uid());
create policy own_products on public.products for select to authenticated using(exists(select 1 from public.merchant_businesses b where b.id=business_id));
create policy own_inventory on public.product_inventory for select to authenticated using(exists(select 1 from public.merchant_businesses b where b.id=business_id));
create policy own_orders on public.orders for select to authenticated using(
 private.is_current_user_active() and payment_status in('paid','refunded') and (
 (private.has_approved_role('merchant') and exists(select 1 from public.merchant_businesses b where b.id=business_id)) or
 (private.has_approved_role('rider') and assigned_rider_id=auth.uid())));
create policy own_items on public.order_items for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id));
insert into public.profiles(id) select ('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,5)i;
insert into public.user_roles values
('10000000-0000-4000-8000-000000000001','merchant','approved'),
('10000000-0000-4000-8000-000000000002','merchant','approved'),
('10000000-0000-4000-8000-000000000003','rider','approved'),
('10000000-0000-4000-8000-000000000004','customer','approved'),
('10000000-0000-4000-8000-000000000005','merchant','approved');
update public.profiles set active=false where id='10000000-0000-4000-8000-000000000005';
insert into public.merchant_businesses values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','approved'),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','approved'),
('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','approved');
insert into public.products select ('40000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'20000000-0000-4000-8000-000000000001','Synthetic product '||i,true from generate_series(1,1005)i;
insert into public.product_inventory select id,business_id,10,4 from public.products;
update public.product_inventory set on_hand=4 where product_id='40000000-0000-4000-8000-000000000001';
insert into public.orders select ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',case when i%2=0 then 'delivered' else 'completed' end,'paid',100000,30000,current_timestamp,current_timestamp from generate_series(1,75)i;
insert into public.order_items select ('50000000-0000-4000-8000-'||lpad(row_number() over(order by id)::text,12,'0'))::uuid,id,business_id,'40000000-0000-4000-8000-000000000001','Synthetic product 1',2,100000 from public.orders;
insert into public.orders select ('30000000-0000-4000-8000-'||lpad((75+i)::text,12,'0'))::uuid,
 '20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',
 case i when 1 then 'placed' when 2 then 'preparing' when 3 then 'in_transit' when 4 then 'rejected' when 5 then 'cancelled' when 6 then 'completed' when 7 then 'completed' else 'completed' end,
 case i when 6 then 'refunded' when 7 then 'pending' else 'paid' end,100000,30000,
 case when i=8 then current_timestamp+interval '1 day' else current_timestamp end,current_timestamp
 from generate_series(1,8)i;
-- Foreign store orders must not leak; same-owner second-store orders must not merge.
insert into public.orders select ('60000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 case when i=1 then '20000000-0000-4000-8000-000000000002'::uuid else '20000000-0000-4000-8000-000000000003'::uuid end,
 null,'completed','paid',9000000,100000,current_timestamp,current_timestamp from generate_series(1,2)i;
