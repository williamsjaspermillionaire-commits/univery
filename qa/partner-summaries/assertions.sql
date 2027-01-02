set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare s jsonb; begin
 s:=public.get_my_merchant_operational_summary('20000000-0000-4000-8000-000000000001');
 assert (s->>'paid_completed_orders')::integer=75,'All 75 completed orders must be counted';
 assert (s->>'paid_orders_today')::integer=80,'Today includes 75 fulfilled, three active and two paid terminal orders';
 assert (s->>'in_progress_orders')::integer=3,'Cancelled/rejected orders must not be active';
 assert (s->>'awaiting_acceptance')::integer=1;
 assert s->>'gross_sales_kobo'='7500000';
 assert s->>'commission_kobo'='750000';
 assert s->>'net_sales_kobo'='6750000';
 assert (s->>'total_products')::integer=1005,'Catalogue counts must exceed API snapshot limits';
 assert (s->>'available_units')::integer=6024;
 assert (s->>'low_stock_count')::integer=1;
 assert s->'top_products'->0->>'quantity'='150';
 assert s->'top_products'->0->>'revenue_kobo'='7500000';
 assert s->'low_stock'->0->>'available_units'='0';
 assert s->>'reporting_timezone'='Africa/Lagos';
 raise notice 'PASS merchant totals, role scope, inventory and insight aggregates beyond 60/1000';
end $$;
do $$ begin
 begin perform public.get_my_merchant_operational_summary('20000000-0000-4000-8000-000000000002');raise exception 'Ownership bypass';exception when insufficient_privilege then null;end;
 begin perform public.get_my_rider_operational_summary();raise exception 'Role bypass';exception when insufficient_privilege then null;end;
 begin perform public.get_my_merchant_operational_summary('20000000-0000-4000-8000-000000000001',current_timestamp+interval '1 day');raise exception 'Invalid period accepted';exception when invalid_parameter_value then null;end;
 raise notice 'PASS foreign-store, wrong-role and invalid-period rejection';
end $$;
set time zone 'Pacific/Honolulu';
do $$ declare s jsonb;begin
 s:=public.get_my_merchant_operational_summary('20000000-0000-4000-8000-000000000001');assert (s->>'paid_orders_today')::integer=80,'Today must use Lagos rather than session timezone';
 s:=public.get_my_merchant_operational_summary('20000000-0000-4000-8000-000000000001',null,current_timestamp-interval '1 day');assert (s->>'paid_completed_orders')::integer=0;assert s->>'gross_sales_kobo'='0';assert (s->>'total_products')::integer=1005,'Stock stays current outside the sales period';
 s:=public.get_my_merchant_operational_summary('20000000-0000-4000-8000-000000000003');assert (s->>'paid_completed_orders')::integer=1,'A second store owned by the same merchant must have its own totals';
 raise notice 'PASS timezone independence, empty reporting period and same-owner store separation';
end $$;
set time zone 'UTC';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$ declare s jsonb;begin
 s:=public.get_my_rider_operational_summary();assert (s->>'paid_completed_orders')::integer=75;assert (s->>'in_progress_orders')::integer=3;assert s->>'gross_delivery_fees_kobo'='2250000';
 raise notice 'PASS assigned rider totals exclude unpaid/refunded/future/foreign records';
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$ begin begin perform public.get_my_merchant_operational_summary('20000000-0000-4000-8000-000000000001');raise exception 'Inactive user accepted';exception when insufficient_privilege then null;end;raise notice 'PASS inactive account rejected';end $$;
select set_config('request.jwt.claim.sub','',false);
do $$ begin begin perform public.get_my_rider_operational_summary();raise exception 'Unauthenticated user accepted';exception when insufficient_privilege then null;end;raise notice 'PASS signed-out account rejected';end $$;
reset role;
do $$ begin
 assert not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in('get_my_merchant_operational_summary','get_my_rider_operational_summary') and p.prosecdef),'No RLS bypass';
 assert not has_function_privilege('anon','public.get_my_merchant_operational_summary(uuid,timestamptz,timestamptz)','execute');
 assert not has_function_privilege('anon','public.get_my_rider_operational_summary(timestamptz,timestamptz)','execute');
 raise notice 'PASS SECURITY INVOKER and anonymous execution lockdown';
end $$;
