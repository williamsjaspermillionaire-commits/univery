-- Synthetic only; runner confines reset to dedicated no-network PostgreSQL container.
drop schema if exists public cascade;drop schema if exists auth cascade;drop schema if exists private cascade;
create schema public;create schema auth;create schema private;
do $$begin
 if not exists(select 1 from pg_roles where rolname='authenticated')then create role authenticated;end if;
 if not exists(select 1 from pg_roles where rolname='anon')then create role anon;end if;
 if not exists(select 1 from pg_roles where rolname='service_role')then create role service_role;end if;
end$$;
grant usage on schema public,auth,private to authenticated,anon,service_role;
create type public.univery_role as enum('customer','merchant','rider','admin','influencer');
create table auth.users(id uuid primary key);
create function auth.uid()returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.profiles(id uuid primary key,active boolean default true,support boolean default false);
create table public.user_roles(user_id uuid,role public.univery_role,status text);
create function private.is_current_user_active()returns boolean language sql stable security definer set search_path='' as $$select coalesce((select active from public.profiles where id=auth.uid()),false)$$;
create function private.has_admin_permission(p_permission text)returns boolean language sql stable security definer set search_path='' as $$select p_permission='support' and coalesce((select support from public.profiles where id=auth.uid()),false)$$;
create function private.has_approved_role(p_role public.univery_role)returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.user_roles where user_id=auth.uid() and role=p_role and status='approved')$$;
create table public.merchant_businesses(id uuid primary key,owner_id uuid,status text);
create table public.rider_profiles(user_id uuid,status text);
create table public.orders(id uuid primary key,customer_id uuid,business_id uuid,assigned_rider_id uuid);
create table public.admin_support_tickets(id uuid primary key default gen_random_uuid(),user_id uuid,order_id uuid,category text,priority text,subject text,message text,status text,assigned_to uuid,resolution text,created_at timestamptz default now(),updated_at timestamptz default now());
create table public.support_ticket_messages(id uuid primary key default gen_random_uuid(),ticket_id uuid not null references public.admin_support_tickets(id),sender_id uuid not null references auth.users(id),message text not null,is_internal boolean not null default false,attachment_paths text[] not null default '{}',created_at timestamptz not null default now());
create table public.audit_logs(id uuid primary key default gen_random_uuid(),actor_id uuid,action text,entity_type text,entity_id text,after_state jsonb);
create table public.user_notifications(id uuid primary key default gen_random_uuid(),user_id uuid,title text check(length(title)<=120),body text check(length(body)<=500),kind text,entity_type text,entity_id uuid);
insert into auth.users select ('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,7)i;
insert into public.profiles select id,true,false from auth.users;
update public.profiles set support=true where id in('10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000004');
update public.profiles set active=false where id='10000000-0000-4000-8000-000000000004';
insert into public.user_roles values('10000000-0000-4000-8000-000000000001','customer','approved'),('10000000-0000-4000-8000-000000000002','customer','approved'),('10000000-0000-4000-8000-000000000003','admin','approved'),('10000000-0000-4000-8000-000000000005','admin','approved'),('10000000-0000-4000-8000-000000000006','merchant','approved'),('10000000-0000-4000-8000-000000000007','rider','approved');
insert into public.merchant_businesses values('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','approved');
insert into public.rider_profiles values('10000000-0000-4000-8000-000000000007','approved');
insert into public.orders values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000007');
insert into public.admin_support_tickets(id,user_id,order_id,category,priority,subject,message,status,resolution)
select ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','payment','normal','Synthetic case '||i,'Synthetic original request',case when i=1 then 'resolved' else 'open' end,'PRIVATE-STAFF-RESOLUTION' from generate_series(1,25)i;
insert into public.admin_support_tickets(id,user_id,category,priority,subject,message,status)values('30000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000002','general','normal','Other user case','Other user private request','open');
insert into public.support_ticket_messages(id,ticket_id,sender_id,message,is_internal,created_at)
select ('50000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','Synthetic public reply '||i,false,now()-interval '1 hour' from generate_series(1,25)i;
insert into public.support_ticket_messages(ticket_id,sender_id,message,is_internal)values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','PRIVATE-INTERNAL-NOTE',true);
