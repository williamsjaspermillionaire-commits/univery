-- A normal customer account can also be an approved, assigned rider.
insert into public.user_roles values('10000000-0000-4000-8000-000000000007','customer','approved');
create function pg_temp.assert(p_check boolean,p_message text)returns void language plpgsql as $$begin if p_check is distinct from true then raise exception 'FAIL: %',p_message;end if;raise notice 'PASS: %',p_message;end$$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000007',true);
select public.report_delivery_handover_issue('20000000-0000-4000-8000-000000000001','pin_problem','Synthetic PIN verification is unavailable; no actual PIN included.','60000000-0000-4000-8000-000000000001') as case_id \gset
select pg_temp.assert(public.report_delivery_handover_issue('20000000-0000-4000-8000-000000000001','pin_problem','Synthetic PIN verification is unavailable; no actual PIN included.','60000000-0000-4000-8000-000000000001')=:'case_id'::uuid,'assigned hybrid customer/rider can report once and safely retry');
select pg_temp.assert(public.get_support_case_thread(:'case_id')->'ticket'->>'status'='open','incident becomes a persistent support case');
select public.submit_support_ticket('20000000-0000-4000-8000-000000000001','delivery','high','Route question','Synthetic route question.');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$begin perform public.report_delivery_handover_issue('20000000-0000-4000-8000-000000000001','address_issue','Foreign issue','60000000-0000-4000-8000-000000000002');raise exception 'foreign reporter allowed';exception when insufficient_privilege then null;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.report_delivery_handover_issue('20000000-0000-4000-8000-000000000001','safety_issue','Synthetic safety fixture.','60000000-0000-4000-8000-000000000003') as safety_case \gset
reset role;
select pg_temp.assert((select priority='urgent' from public.admin_support_tickets where id=:'safety_case'),'safety report is urgent; no response-time promise');
select pg_temp.assert((select status='in_transit' and payment_status='paid' from public.orders limit 1),'reporting never confirms delivery or changes payment');
select pg_temp.assert((select count(*) from public.user_notifications)=1,'rider report creates one generic customer update; retry and customer self-report do not duplicate');
select pg_temp.assert((select priority='high' from public.admin_support_tickets where id=:'case_id'),'ordinary handover issue is high priority');
update public.orders set status='completed';
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000007',true);
select pg_temp.assert(public.report_delivery_handover_issue('20000000-0000-4000-8000-000000000001','pin_problem','Synthetic PIN verification is unavailable; no actual PIN included.','60000000-0000-4000-8000-000000000001')=:'case_id'::uuid,'acknowledgement retry works even if delivery later completed');
do $$begin perform public.report_delivery_handover_issue('20000000-0000-4000-8000-000000000001','pin_problem','New issue after delivery','60000000-0000-4000-8000-000000000004');raise exception 'inactive handover allowed';exception when invalid_parameter_value then null;end$$;
reset role;
update public.orders set status='in_transit',payment_status='pending';
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$begin perform public.report_delivery_handover_issue('20000000-0000-4000-8000-000000000001','pin_problem','Unpaid order','60000000-0000-4000-8000-000000000005');raise exception 'unpaid handover allowed';exception when invalid_parameter_value then null;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
do $$begin perform public.report_delivery_handover_issue('20000000-0000-4000-8000-000000000001','pin_problem','Inactive reporter','60000000-0000-4000-8000-000000000006');raise exception 'inactive reporter allowed';exception when insufficient_privilege then null;end$$;
reset role;
select pg_temp.assert(not has_function_privilege('anon','public.report_delivery_handover_issue(uuid,text,text,uuid)','execute'),'anonymous report denied');
