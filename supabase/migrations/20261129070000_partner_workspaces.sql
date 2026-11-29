-- UNIVERY partner workspaces: merchant/rider onboarding, role-aware order actions and stock.
alter table public.role_applications add column if not exists application_details jsonb not null default '{}'::jsonb;
create table if not exists public.rider_profiles(
 user_id uuid primary key references auth.users(id) on delete cascade,
 campus_id uuid not null references public.campuses(id),
 vehicle_type text not null check(vehicle_type in ('foot','bicycle','motorcycle')),
 emergency_contact_name text,
 emergency_contact_phone text,
 verification_note text,
 status text not null default 'pending_review' check(status in ('pending_review','approved','rejected','suspended')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.rider_profiles enable row level security;
grant select,insert,update on public.rider_profiles to authenticated;
drop policy if exists rider_profiles_self_read on public.rider_profiles;
create policy rider_profiles_self_read on public.rider_profiles for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists rider_profiles_self_insert on public.rider_profiles;
create policy rider_profiles_self_insert on public.rider_profiles for insert to authenticated with check(user_id=(select auth.uid()) and status='pending_review');
drop policy if exists rider_profiles_self_update on public.rider_profiles;
create policy rider_profiles_self_update on public.rider_profiles for update to authenticated using(user_id=(select auth.uid()) and status in ('pending_review','rejected')) with check(user_id=(select auth.uid()) and status in ('pending_review','rejected'));
create or replace function private.sync_rider_profile_approval()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $$
begin
 if new.role='rider'::public.univery_role and new.status='approved' then
  update public.rider_profiles set status='approved',updated_at=now() where user_id=new.user_id and status in ('pending_review','rejected');
 end if;
 return new;
end;$$;
revoke all on function private.sync_rider_profile_approval() from public,anon,authenticated;
drop trigger if exists sync_rider_profile_approval_after_role on public.user_roles;
create trigger sync_rider_profile_approval_after_role after insert or update of status on public.user_roles for each row execute function private.sync_rider_profile_approval();
drop policy if exists orders_rider_read on public.orders;
create policy orders_rider_read on public.orders for select to authenticated
using ((assigned_rider_id=(select auth.uid()) and (select private.has_approved_role('rider'::public.univery_role)) and (select private.is_current_user_active()))
 or (status='ready_for_pickup' and assigned_rider_id is null and (select private.has_approved_role('rider'::public.univery_role)) and (select private.is_current_user_active())));
create table if not exists public.product_inventory(
 product_id uuid primary key references public.products(id) on delete cascade,
 business_id uuid not null references public.merchant_businesses(id) on delete cascade,
 on_hand integer not null default 0 check(on_hand>=0),
 reserved integer not null default 0 check(reserved>=0 and reserved<=on_hand),
 updated_at timestamptz not null default now()
);
alter table public.product_inventory enable row level security;
grant select,insert,update on public.product_inventory to authenticated;
drop policy if exists product_inventory_owner_access on public.product_inventory;
create policy product_inventory_owner_access on public.product_inventory for all to authenticated
using(exists(select 1 from public.merchant_businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved' and (select private.has_approved_role('merchant'::public.univery_role))))
with check(exists(select 1 from public.merchant_businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved' and (select private.has_approved_role('merchant'::public.univery_role))));
create or replace function private.partner_order_action(p_order_id uuid,p_action text)
returns public.orders language plpgsql security definer set search_path=pg_catalog,public,private as $$
declare v_order public.orders; v_user uuid:=auth.uid(); v_business uuid;
begin
 if v_user is null or not private.is_current_user_active() then raise exception 'Sign in to continue'; end if;
 select * into v_order from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 if p_action in ('accept','preparing','ready','reject') then
  select id into v_business from public.merchant_businesses where id=v_order.business_id and owner_id=v_user and status='approved';
  if v_business is null or not private.has_approved_role('merchant'::public.univery_role) then raise exception 'Approved merchant access required'; end if;
  if p_action='reject' and v_order.status='placed' then update public.orders set status='rejected',updated_at=now() where id=p_order_id returning * into v_order;
  elsif p_action='accept' and v_order.status in ('placed','merchant_accepted') then update public.orders set status='merchant_accepted',updated_at=now() where id=p_order_id returning * into v_order;
  elsif p_action='preparing' and v_order.status in ('merchant_accepted','preparing') then update public.orders set status='preparing',updated_at=now() where id=p_order_id returning * into v_order;
  elsif p_action='ready' and v_order.status in ('preparing','ready_for_pickup') then update public.orders set status='ready_for_pickup',updated_at=now() where id=p_order_id returning * into v_order;
  else raise exception 'This order cannot be moved to that stage'; end if;
 elsif p_action in ('claim','picked_up','delivered') then
  if not private.has_approved_role('rider'::public.univery_role) then raise exception 'Approved rider access required'; end if;
  if p_action='claim' and v_order.status='ready_for_pickup' and v_order.assigned_rider_id is null then update public.orders set assigned_rider_id=v_user,status='rider_assigned',updated_at=now() where id=p_order_id returning * into v_order;
  elsif p_action='picked_up' and v_order.assigned_rider_id=v_user and v_order.status in ('rider_assigned','picked_up') then update public.orders set status='picked_up',updated_at=now() where id=p_order_id returning * into v_order;
  elsif p_action='delivered' and v_order.assigned_rider_id=v_user and v_order.status in ('picked_up','in_transit','arriving') then update public.orders set status='delivered',updated_at=now() where id=p_order_id returning * into v_order;
  else raise exception 'This delivery action is not allowed'; end if;
 else raise exception 'Unknown order action'; end if;
 return v_order;
end;$$;
revoke all on function private.partner_order_action(uuid,text) from public,anon;
grant execute on function private.partner_order_action(uuid,text) to authenticated;
create or replace function public.partner_order_action(p_order_id uuid,p_action text)
returns public.orders language plpgsql security definer set search_path=pg_catalog,public,private as $$
begin if auth.uid() is null then raise exception 'Sign in to continue'; end if; return private.partner_order_action(p_order_id,p_action); end;$$;
revoke all on function public.partner_order_action(uuid,text) from public,anon;
grant execute on function public.partner_order_action(uuid,text) to authenticated;
