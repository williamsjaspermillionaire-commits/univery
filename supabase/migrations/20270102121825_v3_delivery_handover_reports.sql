-- Keep all role/ownership safeguards while supporting legitimate multi-role accounts.
create or replace function public.submit_support_ticket(
 p_order_id uuid,p_category text,p_priority text,p_subject text,p_message text
)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
 v_uid uuid:=(select auth.uid()); v_role text; v_ticket_id uuid; v_order public.orders%rowtype;
 v_subject text:=pg_catalog.btrim(coalesce(p_subject,'')); v_message text:=pg_catalog.btrim(coalesce(p_message,''));
begin
 if v_uid is null or private.is_current_user_active() is not true then raise exception 'Active signed-in account required' using errcode='42501'; end if;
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
  -- A person may have several approved roles. Select the role that actually owns
  -- this relationship instead of treating every customer/rider as only a customer.
  if private.has_approved_role('customer'::public.univery_role) and v_order.customer_id=v_uid then v_role:='customer';
  elsif private.has_approved_role('merchant'::public.univery_role) and exists(select 1 from public.merchant_businesses b where b.id=v_order.business_id and b.owner_id=v_uid and b.status='approved') then v_role:='merchant';
  elsif private.has_approved_role('rider'::public.univery_role) and v_order.assigned_rider_id=v_uid and exists(select 1 from public.rider_profiles r where r.user_id=v_uid and r.status='approved') then v_role:='rider';
  else raise exception 'This order is not linked to one of your approved roles' using errcode='42501';end if;
 end if;

 insert into public.admin_support_tickets(user_id,order_id,category,priority,subject,message,status) values(v_uid,p_order_id,p_category,p_priority,v_subject,v_message,'open') returning id into v_ticket_id;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,after_state) values(v_uid,'support.partner_ticket_submitted','admin_support_tickets',v_ticket_id::text,pg_catalog.jsonb_build_object('role',v_role,'order_id',p_order_id,'category',p_category,'priority',p_priority,'status','open'));
 return v_ticket_id;
end;
$$;
revoke all on function public.submit_support_ticket(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_support_ticket(uuid,text,text,text,text) to authenticated;
-- An incident is a support case. Reporting it never confirms delivery, reveals a
-- PIN, changes an order/payment state, sends money or promises a refund.
create function public.report_delivery_handover_issue(p_order_id uuid,p_reason text,p_message text,p_request_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid();v_order public.orders%rowtype;v_existing public.admin_support_tickets%rowtype;v_id uuid;
 v_subject text;v_message text;v_priority text;
begin
 if v_uid is null or private.is_current_user_active() is not true then raise exception 'Active signed-in account required' using errcode='42501';end if;
 if p_order_id is null or p_request_id is null or p_reason is null or p_reason not in('contact_unreachable','address_issue','pin_problem','recipient_dispute','safety_issue','other') or p_message is null or length(btrim(p_message)) not between 1 and 2000 then raise exception 'Choose a reason and provide 1–2,000 characters' using errcode='22023';end if;
 v_subject:='Delivery handover issue · '||replace(p_reason,'_',' ');
 v_message:='Reason: '||replace(p_reason,'_',' ')||E'\n'||btrim(p_message);
 v_priority:=case when p_reason='safety_issue' then 'urgent' else 'high' end;
 perform id from public.profiles where id=v_uid for update;
 select * into v_existing from public.admin_support_tickets where user_id=v_uid and submission_request_id=p_request_id;
 if found then
  if v_existing.order_id is distinct from p_order_id or v_existing.category is distinct from 'delivery' or v_existing.subject is distinct from v_subject or v_existing.message is distinct from v_message or v_existing.priority is distinct from v_priority then raise exception 'Request identifier already used for different details' using errcode='22023';end if;
  return v_existing.id;
 end if;
 select * into v_order from public.orders where id=p_order_id for share;
 if not found then raise exception 'Order unavailable' using errcode='42501';end if;
 if not ((private.has_approved_role('customer'::public.univery_role) is true and v_order.customer_id=v_uid)
  or (private.has_approved_role('rider'::public.univery_role) is true and v_order.assigned_rider_id=v_uid and exists(select 1 from public.rider_profiles r where r.user_id=v_uid and r.status='approved'))) then
  raise exception 'An owned order or assigned approved rider role is required' using errcode='42501';end if;
 if v_order.payment_status is distinct from 'paid' or v_order.status is null or v_order.status not in('rider_assigned','picked_up','in_transit','arriving','delivery_pending_confirmation') then raise exception 'Use a standard support case for an order outside active handover' using errcode='22023';end if;
 v_id:=public.submit_support_ticket(p_order_id,'delivery',v_priority,v_subject,v_message);
 update public.admin_support_tickets set submission_request_id=p_request_id where id=v_id;
 if v_uid is distinct from v_order.customer_id then
  insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)values(v_order.customer_id,'Handover problem reported','A handover problem was reported for your order. Open Orders for fulfilment updates or contact support.','delivery_status','order',p_order_id);
 end if;
 return v_id;
end $$;
revoke all on function public.report_delivery_handover_issue(uuid,text,text,uuid) from public,anon;
grant execute on function public.report_delivery_handover_issue(uuid,text,text,uuid) to authenticated;
