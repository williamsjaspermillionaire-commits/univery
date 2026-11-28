-- UNIVERY admin operations, rider tracking, payouts, support, fraud and staff access.
create schema if not exists private;
create table if not exists public.rider_live_locations (
 user_id uuid primary key references auth.users(id) on delete cascade,
 latitude double precision not null check(latitude between -90 and 90),
 longitude double precision not null check(longitude between -180 and 180),
 accuracy_m double precision,
 availability text not null default 'available' check(availability in ('available','busy','offline')),
 updated_at timestamptz not null default now()
);
alter table public.rider_live_locations enable row level security;
grant select,insert,update on public.rider_live_locations to authenticated;
drop policy if exists rider_locations_rider_write on public.rider_live_locations;
create policy rider_locations_rider_write on public.rider_live_locations for all to authenticated
using(user_id=(select auth.uid()) and (select private.is_current_user_active()) and (select private.has_approved_role('rider'::public.univery_role)))
with check(user_id=(select auth.uid()) and (select private.is_current_user_active()) and (select private.has_approved_role('rider'::public.univery_role)));
alter table public.orders add column if not exists assigned_rider_id uuid references auth.users(id) on delete set null;
create index if not exists orders_assigned_rider_idx on public.orders(assigned_rider_id);
create table if not exists public.admin_payouts (
 id uuid primary key default gen_random_uuid(), payee_id uuid not null references auth.users(id),
 payee_role text not null check(payee_role in ('merchant','rider','influencer')),
 amount_kobo bigint not null check(amount_kobo>0), status text not null default 'pending' check(status in ('pending','approved','paid','rejected')),
 payment_reference text, notes text, created_by uuid not null default auth.uid() references auth.users(id),
 reviewed_by uuid references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.admin_support_tickets (
 id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete set null,
 order_id uuid references public.orders(id) on delete set null, category text not null default 'general',
 subject text not null, message text not null, status text not null default 'open' check(status in ('open','in_progress','waiting','resolved','closed')),
 priority text not null default 'normal' check(priority in ('low','normal','high','urgent')), assigned_to uuid references auth.users(id),
 resolution text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.admin_fraud_flags (
 id uuid primary key default gen_random_uuid(), order_id uuid references public.orders(id) on delete set null,
 user_id uuid references auth.users(id) on delete set null, reason text not null,
 severity text not null default 'medium' check(severity in ('low','medium','high','critical')),
 status text not null default 'open' check(status in ('open','reviewing','cleared','confirmed')),
 review_notes text, created_by uuid not null default auth.uid() references auth.users(id),
 reviewed_by uuid references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.admin_staff_permissions (
 user_id uuid not null references auth.users(id) on delete cascade, permission text not null,
 granted_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now(),
 primary key(user_id,permission)
);
alter table public.admin_payouts enable row level security;
alter table public.admin_support_tickets enable row level security;
alter table public.admin_fraud_flags enable row level security;
alter table public.admin_staff_permissions enable row level security;
grant select,insert,update,delete on public.admin_payouts,public.admin_support_tickets,public.admin_fraud_flags,public.admin_staff_permissions to authenticated;

create or replace function private.is_univery_owner() returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from auth.users u where u.id=(select auth.uid()) and lower(coalesce(u.email,''))='williamsjaspermillionaire@gmail.com'); $$;
revoke all on function private.is_univery_owner() from public;
grant execute on function private.is_univery_owner() to authenticated;
create or replace function private.has_admin_permission(p_permission text) returns boolean language sql stable security definer set search_path=''
as $$ select (select private.is_current_user_active()) and (select private.has_approved_role('admin'::public.univery_role))
and ((select private.is_univery_owner()) or exists(select 1 from public.admin_staff_permissions sp where sp.user_id=(select auth.uid()) and sp.permission in (p_permission,'*'))); $$;
revoke all on function private.has_admin_permission(text) from public;
grant execute on function private.has_admin_permission(text) to authenticated;

drop policy if exists admin_payouts_access on public.admin_payouts;
create policy admin_payouts_access on public.admin_payouts for all to authenticated using((select private.has_admin_permission('finance'))) with check((select private.has_admin_permission('finance')));
drop policy if exists admin_support_access on public.admin_support_tickets;
create policy admin_support_access on public.admin_support_tickets for all to authenticated using((select private.has_admin_permission('support'))) with check((select private.has_admin_permission('support')));
drop policy if exists admin_fraud_access on public.admin_fraud_flags;
create policy admin_fraud_access on public.admin_fraud_flags for all to authenticated using((select private.has_admin_permission('fraud'))) with check((select private.has_admin_permission('fraud')));
drop policy if exists admin_staff_permissions_owner on public.admin_staff_permissions;
create policy admin_staff_permissions_owner on public.admin_staff_permissions for all to authenticated
using((select private.is_univery_owner()) and (select private.is_current_user_active()) and (select private.has_approved_role('admin'::public.univery_role)))
with check((select private.is_univery_owner()) and (select private.is_current_user_active()) and (select private.has_approved_role('admin'::public.univery_role)));

drop policy if exists orders_admin_read on public.orders;
drop policy if exists orders_admin_read on public.orders;
create policy orders_admin_read on public.orders for select to authenticated using((select private.has_admin_permission('orders')) or (select private.has_admin_permission('analytics')) or (select private.has_admin_permission('fraud')));
drop policy if exists order_events_admin_read on public.order_events;
drop policy if exists order_events_admin_read on public.order_events;
create policy order_events_admin_read on public.order_events for select to authenticated using((select private.has_admin_permission('orders')));
drop policy if exists order_items_admin_read on public.order_items;
drop policy if exists order_items_admin_read on public.order_items;
create policy order_items_admin_read on public.order_items for select to authenticated using((select private.has_admin_permission('orders')));
drop policy if exists merchant_businesses_admin_read on public.merchant_businesses;
drop policy if exists merchant_businesses_admin_read on public.merchant_businesses;
create policy merchant_businesses_admin_read on public.merchant_businesses for select to authenticated using((select private.has_admin_permission('merchants')));
drop policy if exists merchant_businesses_admin_update on public.merchant_businesses;
create policy merchant_businesses_admin_update on public.merchant_businesses for update to authenticated using((select private.has_admin_permission('merchants'))) with check((select private.has_admin_permission('merchants')));
drop policy if exists products_admin_read on public.products;
drop policy if exists products_admin_read on public.products;
create policy products_admin_read on public.products for select to authenticated using((select private.has_admin_permission('products')));
drop policy if exists product_categories_admin_read on public.product_categories;
drop policy if exists product_categories_admin_read on public.product_categories;
create policy product_categories_admin_read on public.product_categories for select to authenticated using((select private.has_admin_permission('products')));
drop policy if exists product_inventory_admin_read on public.product_inventory;
drop policy if exists product_inventory_admin_read on public.product_inventory;
create policy product_inventory_admin_read on public.product_inventory for select to authenticated using((select private.has_admin_permission('products')));
drop policy if exists audit_logs_admin_read on public.audit_logs;
drop policy if exists audit_logs_admin_read on public.audit_logs;
create policy audit_logs_admin_read on public.audit_logs for select to authenticated using((select private.has_admin_permission('audit')));
drop policy if exists audit_logs_admin_insert on public.audit_logs;
create policy audit_logs_admin_insert on public.audit_logs for insert to authenticated with check((select private.has_admin_permission('audit')) and actor_id=(select auth.uid()));
drop policy if exists profiles_read_self_or_admin on public.profiles;
drop policy if exists profiles_read_self_or_admin on public.profiles;
create policy profiles_read_self_or_admin on public.profiles for select to authenticated using(((select private.is_current_user_not_suspended()) and id=(select auth.uid())) or (select private.has_admin_permission('customers')));
drop policy if exists role_applications_read_self_or_admin on public.role_applications;
drop policy if exists role_applications_read_self_or_admin on public.role_applications;
create policy role_applications_read_self_or_admin on public.role_applications for select to authenticated using(((select private.is_current_user_not_suspended()) and user_id=(select auth.uid())) or (select private.has_admin_permission('applications')) or (select private.has_admin_permission('influencers')));
drop policy if exists role_applications_admin_update on public.role_applications;
create policy role_applications_admin_update on public.role_applications for update to authenticated using((select private.has_admin_permission('applications')) or (select private.has_admin_permission('influencers'))) with check((select private.has_admin_permission('applications')) or (select private.has_admin_permission('influencers')));
drop policy if exists user_roles_read_self_or_admin on public.user_roles;
drop policy if exists user_roles_read_self_or_admin on public.user_roles;
create policy user_roles_read_self_or_admin on public.user_roles for select to authenticated using(((select private.is_current_user_not_suspended()) and user_id=(select auth.uid())) or (select private.has_admin_permission('staff')) or ((select private.has_admin_permission('applications')) and role <> 'admin'::public.univery_role) or ((select private.has_admin_permission('influencers')) and role='influencer'::public.univery_role) or ((select private.has_admin_permission('orders')) and role='rider'::public.univery_role) or ((select private.has_admin_permission('live_deliveries')) and role='rider'::public.univery_role));
drop policy if exists user_roles_owner_manage on public.user_roles;
drop policy if exists user_roles_admin_activate on public.user_roles;
create policy user_roles_admin_activate on public.user_roles for insert to authenticated with check(((select private.has_admin_permission('applications')) or (select private.has_admin_permission('influencers'))) and role <> 'admin'::public.univery_role);
drop policy if exists user_roles_admin_update_activate on public.user_roles;
create policy user_roles_admin_update_activate on public.user_roles for update to authenticated using(((select private.has_admin_permission('applications')) or (select private.has_admin_permission('influencers'))) and role <> 'admin'::public.univery_role) with check(((select private.has_admin_permission('applications')) or (select private.has_admin_permission('influencers'))) and role <> 'admin'::public.univery_role);
create policy user_roles_owner_manage on public.user_roles for all to authenticated using((select private.is_univery_owner()) and (select private.is_current_user_active()) and (select private.has_approved_role('admin'::public.univery_role))) with check((select private.is_univery_owner()) and (select private.is_current_user_active()) and (select private.has_approved_role('admin'::public.univery_role)));
drop policy if exists audit_logs_admin_insert on public.audit_logs;
drop policy if exists audit_logs_admin_insert on public.audit_logs;
create policy audit_logs_admin_insert on public.audit_logs for insert to authenticated with check((select private.has_admin_permission('audit')) and actor_id=(select auth.uid()));

create index if not exists admin_payouts_status_idx on public.admin_payouts(status,created_at desc);
create index if not exists admin_support_status_idx on public.admin_support_tickets(status,priority,created_at desc);
create index if not exists admin_fraud_status_idx on public.admin_fraud_flags(status,severity,created_at desc);
create index if not exists rider_live_locations_updated_idx on public.rider_live_locations(updated_at desc);

drop policy if exists admin_staff_permissions_self_read on public.admin_staff_permissions;
create policy admin_staff_permissions_self_read on public.admin_staff_permissions for select to authenticated
using(user_id=(select auth.uid()) and (select private.is_current_user_active()) and (select private.has_approved_role('admin'::public.univery_role)));
drop policy if exists campuses_admin_read on public.campuses;
create policy campuses_admin_read on public.campuses for select to authenticated using((select private.has_admin_permission('campuses')));
drop policy if exists universities_admin_read on public.universities;
create policy universities_admin_read on public.universities for select to authenticated using((select private.has_admin_permission('universities')));
drop policy if exists admin_payouts_analytics_read on public.admin_payouts;
create policy admin_payouts_analytics_read on public.admin_payouts for select to authenticated using((select private.has_admin_permission('analytics')));

drop policy if exists rider_locations_admin_read on public.rider_live_locations;
create policy rider_locations_admin_read on public.rider_live_locations for select to authenticated
using((select private.has_admin_permission('live_deliveries')));
drop policy if exists orders_admin_update on public.orders;
create policy orders_admin_update on public.orders for update to authenticated
using((select private.has_admin_permission('orders'))) with check((select private.has_admin_permission('orders')));

drop policy if exists admin_support_customer_insert on public.admin_support_tickets;
create policy admin_support_customer_insert on public.admin_support_tickets for insert to authenticated
with check(user_id=(select auth.uid()) and (select private.is_current_user_active()) and (select private.has_approved_role('customer'::public.univery_role)));
drop policy if exists admin_support_customer_read on public.admin_support_tickets;
create policy admin_support_customer_read on public.admin_support_tickets for select to authenticated
using(user_id=(select auth.uid()) and (select private.is_current_user_active()) and (select private.has_approved_role('customer'::public.univery_role)));
