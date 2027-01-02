-- Synthetic, isolated QA fixture only. This is not a production schema reset.
drop schema if exists public cascade;drop schema if exists auth cascade;drop schema if exists private cascade;
create schema public;create schema auth;create schema private;
do $$begin
 if not exists(select 1 from pg_roles where rolname='authenticated')then create role authenticated;end if;
 if not exists(select 1 from pg_roles where rolname='anon')then create role anon;end if;
 if not exists(select 1 from pg_roles where rolname='service_role')then create role service_role;end if;
end $$;
grant usage on schema public,auth,private to authenticated,anon,service_role;
create function auth.uid()returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table auth.users(id uuid primary key);
create table public.profiles(id uuid primary key,active boolean,finance boolean);
create function private.is_current_user_active()returns boolean language sql stable security definer set search_path='' as $$select coalesce((select active from public.profiles where id=auth.uid()),false)$$;
create function private.has_admin_permission(p_permission text)returns boolean language sql stable security definer set search_path='' as $$select coalesce((select finance from public.profiles where id=auth.uid()),false) and p_permission='finance'$$;
create table public.orders(id uuid primary key,customer_id uuid,total_kobo bigint,status text,payment_status text);
create table public.payment_transactions(id uuid primary key,order_id uuid references public.orders(id),customer_id uuid,reference text unique,amount_kobo bigint,currency text,provider text,status text,created_at timestamptz,paid_at timestamptz,authorization_url text,access_code text);
insert into auth.users values('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002'),('10000000-0000-4000-8000-000000000003');
insert into public.profiles values('10000000-0000-4000-8000-000000000001',true,true),('10000000-0000-4000-8000-000000000002',true,false),('10000000-0000-4000-8000-000000000003',false,true);
insert into public.orders select ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'10000000-0000-4000-8000-000000000002',10000,'awaiting_payment','pending' from generate_series(1,31)i;
insert into public.payment_transactions select ('30000000-0000-4000-8000-'||lpad(row_number()over(order by id)::text,12,'0'))::uuid,id,customer_id,'UNI-TEST-'||lpad(row_number()over(order by id)::text,12,'0'),total_kobo,'NGN','paystack','initialized',now()-interval '20 minutes',null,'SYNTHETIC-CHECKOUT-PRIVATE','SYNTHETIC-ACCESS-PRIVATE' from public.orders;
update public.payment_transactions set amount_kobo=11000 where reference='UNI-TEST-000000000001';
update public.payment_transactions set status='success' where reference='UNI-TEST-000000000002';
update public.payment_transactions set status='success' where reference='UNI-TEST-000000000003';
update public.orders set status='cancelled',payment_status='paid' where id='20000000-0000-4000-8000-000000000003';
update public.payment_transactions set status='failed' where reference='UNI-TEST-000000000004';
