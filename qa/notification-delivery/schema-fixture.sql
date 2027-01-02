-- Synthetic fixture confined to the dedicated no-network QA PostgreSQL container.
drop schema if exists public cascade;
drop schema if exists auth cascade;
drop schema if exists private cascade;
create schema public;create schema auth;create schema private;
do $$ begin
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role;end if;
end $$;
grant usage on schema public,auth,private to authenticated,anon,service_role;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
create table public.profiles(id uuid primary key,suspended_at timestamptz,onboarding_completed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function private.is_current_user_active() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=auth.uid() and p.suspended_at is null and p.onboarding_completed_at is not null and u.email_confirmed_at is not null)$$;
revoke all on function private.is_current_user_active() from public,anon;
grant execute on function private.is_current_user_active() to authenticated;
create table public.push_subscriptions(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),token text unique not null,platform text default 'web',created_at timestamptz default now(),updated_at timestamptz default now(),last_seen_at timestamptz default now());
create table public.user_notifications(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),title text,body text,kind text,entity_type text,entity_id uuid,created_at timestamptz default now(),read_at timestamptz);
insert into auth.users values('10000000-0000-4000-8000-000000000001',now()),('10000000-0000-4000-8000-000000000002',now()),('10000000-0000-4000-8000-000000000003',now());
insert into public.profiles select id,null,now() from auth.users;
insert into public.push_subscriptions(id,user_id,token) values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','synthetic-fcm-device-one'),('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','synthetic-fcm-device-two'),('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','synthetic-fcm-device-other');
