create or replace function public.submit_support_ticket(
 p_order_id uuid,p_category text,p_priority text,p_subject text,p_message text
)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
 v_uid uuid:=(select auth.uid()); v_role text; v_ticket_id uuid; v_order public.orders%rowtype;
 v_subject text:=pg_catalog.btrim(coalesce(p_subject,'')); v_message text:=pg_catalog.btrim(coalesce(p_message,''));
begin
 if v_uid is null or not private.is_current_user_active() then raise exception 'Active signed-in account required' using errcode='42501'; end if;
 if private.has_approved_role('customer'::public.univery_role) then v_role:='customer';
 elsif private.has_approved_role('merchant'::public.univery_role) and exists(select 1 from public.merchant_businesses b where b.owner_id=v_uid and b.status='approved') then v_role:='merchant';
 elsif private.has_approved_role('rider'::public.univery_role) and exists(select 1 from public.rider_profiles r where r.user_id=v_uid and r.status='approved') then v_role:='rider';
 else raise exception 'An approved customer, merchant or rider account is required' using errcode='42501'; end if;
 if p_category is null or p_category not in ('general','delivery','payment','merchant','rider') then raise exception 'Choose a valid support category'; end if;
 if p_priority is null or p_priority not in ('low','normal','high','urgent') then raise exception 'Choose a valid priority'; end if;
 if pg_catalog.length(v_subject) not between 1 and 160 then raise exception 'Subject must be 1–160 characters'; end if;
 if pg_catalog.length(v_message) not between 1 and 4000 then raise exception 'Issue details must be 1–4,000 characters'; end if;
 if p_order_id is not null then
  select o.* into v_order from public.orders o where o.id=p_order_id for share;
  if not found then raise exception 'Order not found'; end if;
  if v_role='customer' and v_order.customer_id<>v_uid then raise exception 'This order does not belong to your account' using errcode='42501';
  elsif v_role='merchant' and not exists(select 1 from public.merchant_businesses b where b.id=v_order.business_id and b.owner_id=v_uid and b.status='approved') then raise exception 'This order does not belong to your approved store' using errcode='42501';
  elsif v_role='rider' and v_order.assigned_rider_id<>v_uid then raise exception 'You are not assigned to this delivery' using errcode='42501'; end if;
 end if;
 insert into public.admin_support_tickets(user_id,order_id,category,priority,subject,message,status) values(v_uid,p_order_id,p_category,p_priority,v_subject,v_message,'open') returning id into v_ticket_id;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,after_state) values(v_uid,'support.partner_ticket_submitted','admin_support_tickets',v_ticket_id::text,pg_catalog.jsonb_build_object('role',v_role,'order_id',p_order_id,'category',p_category,'priority',p_priority,'status','open'));
 return v_ticket_id;
end;
$$;
revoke all on function public.submit_support_ticket(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_support_ticket(uuid,text,text,text,text) to authenticated;