create or replace function private.dispatch_order_to_next_rider(p_order_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare o public.orders%rowtype; r uuid;
begin
 select * into o from public.orders where id=p_order_id for update;
 if not found or o.status<>'ready_for_pickup' or o.payment_status<>'paid' or o.assigned_rider_id is not null then return null; end if;
 update public.rider_dispatch_offers set status='expired',responded_at=now() where order_id=p_order_id and status='offered' and expires_at<=now();
 select rp.user_id into r from public.rider_profiles rp join public.user_roles ur on ur.user_id=rp.user_id and ur.role='rider'::public.univery_role and ur.status='approved' join public.profiles p on p.id=rp.user_id and p.suspended_at is null
 where rp.status='approved' and rp.is_available and rp.campus_id=o.campus_id and not exists(select 1 from public.orders a where a.assigned_rider_id=rp.user_id and a.status in('rider_assigned','picked_up','in_transit','arriving')) and not exists(select 1 from public.rider_dispatch_offers x where x.order_id=p_order_id and x.rider_id=rp.user_id)
 order by (select count(*) from public.rider_dispatch_offers x where x.rider_id=rp.user_id and x.status='offered' and x.expires_at>now()),rp.created_at limit 1;
 if r is null then return null; end if;
 insert into public.rider_dispatch_offers(order_id,rider_id,expires_at) values(p_order_id,r,now()+interval '90 seconds'); return r;
end $$;
revoke all on function private.dispatch_order_to_next_rider(uuid) from public,anon,authenticated;
create or replace function public.rider_set_availability(p_is_available boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c uuid; oid uuid;
begin
 if u is null or not private.is_current_user_active() or not private.has_approved_role('rider'::public.univery_role) then raise exception 'Approved rider access required'; end if;
 update public.rider_profiles set is_available=p_is_available,updated_at=now() where user_id=u and status='approved' returning campus_id into c;
 if not found then raise exception 'Approved rider profile required'; end if;
 if not p_is_available then
  update public.rider_dispatch_offers set status='expired',responded_at=now() where rider_id=u and status='offered';
  for oid in select distinct order_id from public.rider_dispatch_offers where rider_id=u and status='expired' and order_id in(select id from public.orders where status='ready_for_pickup' and payment_status='paid' and assigned_rider_id is null)
  loop perform private.dispatch_order_to_next_rider(oid); end loop;
 else
  for oid in select id from public.orders where campus_id=c and status='ready_for_pickup' and payment_status='paid' and assigned_rider_id is null order by created_at
  loop perform private.dispatch_order_to_next_rider(oid); end loop;
 end if; return p_is_available;
end $$;
revoke all on function public.rider_set_availability(boolean) from public,anon; grant execute on function public.rider_set_availability(boolean) to authenticated;
create or replace function public.rider_respond_dispatch_offer(p_order_id uuid,p_accept boolean) returns public.orders language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); o public.orders%rowtype; d public.rider_dispatch_offers%rowtype;
begin
 if u is null or not private.is_current_user_active() or not private.has_approved_role('rider'::public.univery_role) then raise exception 'Approved rider access required'; end if;
 select * into o from public.orders where id=p_order_id for update; if not found then raise exception 'Order not found'; end if;
 select * into d from public.rider_dispatch_offers where order_id=p_order_id and rider_id=u for update;
 if not found or d.status<>'offered' or d.expires_at<=now() or o.status<>'ready_for_pickup' or o.payment_status<>'paid' or o.assigned_rider_id is not null then raise exception 'Dispatch offer expired or unavailable'; end if;
 if p_accept then
  if not exists(select 1 from public.rider_profiles rp where rp.user_id=u and rp.status='approved' and rp.is_available and rp.campus_id=o.campus_id) then raise exception 'Go online to accept dispatch offers'; end if;
  update public.rider_profiles set is_available=false,updated_at=now() where user_id=u and status='approved';
  update public.rider_dispatch_offers set status='accepted',responded_at=now() where id=d.id;
  update public.rider_dispatch_offers set status='expired',responded_at=now() where rider_id=u and order_id<>p_order_id and status='offered';
  update public.orders set assigned_rider_id=u,status='rider_assigned',updated_at=now() where id=p_order_id returning * into o;
 else update public.rider_dispatch_offers set status='declined',responded_at=now() where id=d.id; perform private.dispatch_order_to_next_rider(p_order_id); end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state) values(u,case when p_accept then 'rider.dispatch.accepted' else 'rider.dispatch.declined' end,'orders',p_order_id::text,jsonb_build_object('offer','offered'),jsonb_build_object('offer',case when p_accept then 'accepted' else 'declined' end,'rider_id',o.assigned_rider_id)); return o;
end $$;
revoke all on function public.rider_respond_dispatch_offer(uuid,boolean) from public,anon; grant execute on function public.rider_respond_dispatch_offer(uuid,boolean) to authenticated;
