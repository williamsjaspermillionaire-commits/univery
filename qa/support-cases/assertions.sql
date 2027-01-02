create function pg_temp.assert(p_check boolean,p_message text)returns void language plpgsql as $$begin if p_check is distinct from true then raise exception 'FAIL: %',p_message;end if;raise notice 'PASS: %',p_message;end$$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.assert(jsonb_array_length(public.get_my_support_cases()->'items')=10,'cases bounded to ten per page');
select pg_temp.assert(jsonb_array_length(public.get_my_support_cases(3)->'items')=5,'history third page contains remaining five');
select pg_temp.assert(jsonb_array_length(public.get_my_support_cases(1,'resolved')->'items')=1,'resolved filter');
select pg_temp.assert(public.get_my_support_cases()::text not like '%PRIVATE-%','case list excludes internal resolution');
select pg_temp.assert(public.get_support_case_thread('30000000-0000-4000-8000-000000000001')::text not like '%PRIVATE-%','customer thread excludes internal message and resolution');
select pg_temp.assert(jsonb_array_length(public.get_support_case_thread('30000000-0000-4000-8000-000000000001')->'messages')=20,'latest twenty public messages');
select pg_temp.assert((public.get_support_case_thread('30000000-0000-4000-8000-000000000001')->>'has_more')::boolean,'older public messages available');
select (public.get_support_case_thread('30000000-0000-4000-8000-000000000001')->'messages'->0->>'id') as cursor_id,(public.get_support_case_thread('30000000-0000-4000-8000-000000000001')->'messages'->0->>'created_at') as cursor_at \gset
select pg_temp.assert(jsonb_array_length(public.get_support_case_thread('30000000-0000-4000-8000-000000000001',:'cursor_at',:'cursor_id')->'messages')=5,'stable cursor fetches five older messages without internal notes');
do $$begin perform public.get_support_case_thread('30000000-0000-4000-8000-000000000099');raise exception 'foreign case exposed';exception when insufficient_privilege then null;end$$;
do $$begin perform public.post_support_case_message('30000000-0000-4000-8000-000000000001','forged internal','60000000-0000-4000-8000-000000000001',true);raise exception 'customer wrote internal';exception when insufficient_privilege then null;end$$;
select public.create_my_support_case('20000000-0000-4000-8000-000000000001','payment','Check payment','Synthetic new case','60000000-0000-4000-8000-000000000002') as new_case \gset
select pg_temp.assert(public.create_my_support_case('20000000-0000-4000-8000-000000000001','payment','Check payment','Synthetic new case','60000000-0000-4000-8000-000000000002')=:'new_case'::uuid,'submission retry returns same case');
do $$begin perform public.create_my_support_case(null,'payment','Changed','Different details','60000000-0000-4000-8000-000000000002');raise exception 'request identifier reused for different payload';exception when invalid_parameter_value then null;end$$;
select public.post_support_case_message('30000000-0000-4000-8000-000000000001','Please review my case again.','60000000-0000-4000-8000-000000000003') as reply_id \gset
select pg_temp.assert(public.post_support_case_message('30000000-0000-4000-8000-000000000001','Please review my case again.','60000000-0000-4000-8000-000000000003')=:'reply_id'::uuid,'reply retry is idempotent');
select pg_temp.assert(public.get_support_case_thread('30000000-0000-4000-8000-000000000001')->'ticket'->>'status'='open','follow-up reopens resolved case');
do $$begin perform public.post_support_case_message('30000000-0000-4000-8000-000000000099','foreign write','60000000-0000-4000-8000-000000000004');raise exception 'foreign write allowed';exception when insufficient_privilege then null;end$$;
do $$begin perform public.post_support_case_message('30000000-0000-4000-8000-000000000001',repeat('a',4001),'60000000-0000-4000-8000-000000000005');raise exception 'oversized write allowed';exception when invalid_parameter_value then null;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$begin perform public.create_my_support_case('20000000-0000-4000-8000-000000000001','general','Foreign order','Not mine','60000000-0000-4000-8000-000000000006');raise exception 'foreign order attached';exception when insufficient_privilege then null;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select pg_temp.assert(public.get_support_case_thread('30000000-0000-4000-8000-000000000001')::text like '%PRIVATE-INTERNAL-NOTE%','authorized support can read existing internal notes');
select public.post_support_case_message('30000000-0000-4000-8000-000000000001','We are checking the payment with the provider.','60000000-0000-4000-8000-000000000007') as public_reply \gset
select pg_temp.assert(public.post_support_case_message('30000000-0000-4000-8000-000000000001','We are checking the payment with the provider.','60000000-0000-4000-8000-000000000007')=:'public_reply'::uuid,'admin public reply retry does not duplicate notification');
select public.post_support_case_message('30000000-0000-4000-8000-000000000001','PRIVATE-NEW-INTERNAL','60000000-0000-4000-8000-000000000008',true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',true);
do $$begin perform public.get_support_case_thread('30000000-0000-4000-8000-000000000001');raise exception 'non-support staff exposed case';exception when insufficient_privilege then null;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
do $$begin perform public.get_my_support_cases();raise exception 'inactive allowed';exception when insufficient_privilege then null;end$$;
reset role;
select pg_temp.assert((select count(*) from public.user_notifications)=1,'one generic notification for public reply; none for internal or duplicate');
select pg_temp.assert((select count(*) from public.audit_logs where action='support.message_created')=3,'messages are audited once each without content');
update public.admin_support_tickets set status='waiting',resolution='PRIVATE-UPDATED-RESOLUTION' where id='30000000-0000-4000-8000-000000000001';
select pg_temp.assert((select count(*) from public.user_notifications)=2,'status change adds a durable generic update');
select pg_temp.assert(not exists(select 1 from public.user_notifications where body like '%PRIVATE-%'),'notification cannot leak internal content');
select pg_temp.assert(not has_table_privilege('authenticated','public.support_ticket_messages','select'),'direct client message-table access denied');
select pg_temp.assert(not has_function_privilege('anon','public.get_support_case_thread(uuid,timestamptz,uuid)','execute'),'anonymous conversation access denied');
