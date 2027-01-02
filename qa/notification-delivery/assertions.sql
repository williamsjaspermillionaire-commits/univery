insert into public.notification_preferences(user_id,push_enabled) values('10000000-0000-4000-8000-000000000001',true),('10000000-0000-4000-8000-000000000002',false);
insert into public.user_notifications(id,user_id,title,body,kind) values
('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Synthetic order','Synthetic fixture','order_status'),
('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Synthetic disabled','Synthetic fixture','order_status');
do $$ begin
 assert (select count(*) from private.notification_delivery_jobs)=2,'One job per subscribed opted-in device';
 insert into private.notification_delivery_jobs(notification_id,subscription_id,user_id) select notification_id,subscription_id,user_id from private.notification_delivery_jobs on conflict(notification_id,subscription_id) do nothing;
 assert (select count(*) from private.notification_delivery_jobs)=2,'Repeated enqueue must not duplicate a device event';
 assert not has_table_privilege('authenticated','private.notification_delivery_jobs','select');
 assert not has_function_privilege('authenticated','public.claim_notification_delivery_jobs(integer)','execute');
 assert not has_function_privilege('anon','public.get_my_push_delivery_status()','execute');
 raise notice 'PASS durable per-device fanout and privileged queue access';
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare s jsonb; begin
 s:=public.get_my_push_delivery_status();assert (s->>'device_count')::integer=2;assert (s->>'pending_count')::integer=2;assert (s->>'delivery_enabled')::boolean=false,'Disabled until sender heartbeat';
 begin insert into public.notification_preferences(user_id) values('10000000-0000-4000-8000-000000000003');raise exception 'Preference ownership bypass';exception when insufficient_privilege then null;end;
 raise notice 'PASS owner-only preference writes and truthful initial readiness';
end $$;
reset role;
set role service_role;
select public.record_notification_sender_health(true,'univery-qa-sender',null);
-- Job identifiers/tokens are deliberately not printed by this fixture.
do $$ declare j record; n integer:=0; begin
 for j in select * from public.claim_notification_delivery_jobs(1) loop
  n:=n+1;assert j.attempt=1;assert (public.authorize_notification_delivery_job(j.job_id,j.lease_id)->>'allowed')::boolean;
  assert public.settle_notification_delivery_job(j.job_id,gen_random_uuid(),'sent')=false,'Stale lease cannot settle';
  assert public.settle_notification_delivery_job(j.job_id,j.lease_id,'sent')=true;
  assert public.settle_notification_delivery_job(j.job_id,j.lease_id,'sent')=false,'Settlement is idempotent';
 end loop;assert n=1;
 raise notice 'PASS claim, authorization, lease fencing and idempotent acknowledgement';
end $$;
reset role;
-- Change preferences between claim and send: the final authorization must reject it.
set role service_role;
do $$ declare j record;begin
 select * into j from public.claim_notification_delivery_jobs(1);
 perform set_config('qa.job_id',j.job_id::text,false);perform set_config('qa.lease_id',j.lease_id::text,false);
end $$;
reset role;
update public.notification_preferences set push_enabled=false where user_id='10000000-0000-4000-8000-000000000001';
set role service_role;
do $$ begin
 assert (public.authorize_notification_delivery_job(current_setting('qa.job_id')::uuid,current_setting('qa.lease_id')::uuid)->>'allowed')::boolean=false;
 assert public.settle_notification_delivery_job(current_setting('qa.job_id')::uuid,current_setting('qa.lease_id')::uuid,'skipped','PREFERENCE_DISABLED');
 raise notice 'PASS last-moment consent recheck';
end $$;
reset role;
update public.notification_preferences set push_enabled=true,quiet_hours_start='22:00',quiet_hours_end='07:00',timezone='Africa/Lagos' where user_id='10000000-0000-4000-8000-000000000001';
do $$ declare d jsonb;begin
 d:=private.notification_push_decision('10000000-0000-4000-8000-000000000001','order_status','2027-01-02T22:30:00+01');
 assert d->>'reason'='QUIET_HOURS';assert (d->>'defer_until')::timestamptz='2027-01-03T07:00:00+01'::timestamptz;
 d:=private.notification_push_decision('10000000-0000-4000-8000-000000000001','order_status','2027-01-03T08:00:00+01');assert (d->>'allowed')::boolean;
 d:=private.notification_push_decision('10000000-0000-4000-8000-000000000001','promotion','2027-01-03T08:00:00+01');assert d->>'reason'='CATEGORY_DISABLED';
 raise notice 'PASS timezone-aware overnight quiet hours and promotion opt-in';
end $$;
update public.notification_preferences set quiet_hours_start=null,quiet_hours_end=null where user_id='10000000-0000-4000-8000-000000000001';
insert into public.user_notifications(user_id,title,body,kind) values('10000000-0000-4000-8000-000000000001','Synthetic invalid token','Fixture','delivery_status');
set role service_role;
do $$ declare j record;begin
 select * into j from public.claim_notification_delivery_jobs(1);assert public.settle_notification_delivery_job(j.job_id,j.lease_id,'failed','UNREGISTERED');
end $$;
reset role;
do $$ begin
 assert (select count(*) from public.push_subscriptions)=3,'Invalid registrations are disabled, not deleted';
 assert (select count(*) from public.push_subscriptions where disabled_at is not null)=1;
 assert not exists(select 1 from private.notification_delivery_jobs j join public.push_subscriptions s on s.id=j.subscription_id where s.disabled_at is not null and j.status in('pending','retry'));
 raise notice 'PASS invalid device tombstones preserve records and stop pending retries';
end $$;
-- Retry budget and quiet-hour edge cases are exercised without external delivery.
update private.notification_delivery_jobs set status='skipped' where status in('pending','retry','sending');
insert into public.user_notifications(id,user_id,title,body,kind) values('30000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000001','Synthetic retry budget','Fixture','order_status');
do $$ declare j record; i integer;begin
 for i in 1..5 loop
  select * into j from public.claim_notification_delivery_jobs(1);assert j.attempt=i;
  assert public.settle_notification_delivery_job(j.job_id,j.lease_id,'retry','UNAVAILABLE',5);
  update private.notification_delivery_jobs set available_at=now()-interval '1 second' where id=j.job_id;
 end loop;
 assert (select status from private.notification_delivery_jobs where id=j.job_id)='failed';
 assert (select attempts from private.notification_delivery_jobs where id=j.job_id)=5;
 raise notice 'PASS bounded retry budget terminates after five attempts';
end $$;
update public.notification_preferences set quiet_hours_start='07:00',quiet_hours_end='07:00' where user_id='10000000-0000-4000-8000-000000000001';
insert into public.user_notifications(id,user_id,title,body,kind) values('30000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000001','Synthetic all-day quiet','Fixture','order_status');
do $$ begin
 assert not exists(select 1 from public.claim_notification_delivery_jobs(5));
 assert exists(select 1 from private.notification_delivery_jobs where notification_id='30000000-0000-4000-8000-000000000010' and attempts=0 and status='retry' and available_at>now());
 raise notice 'PASS quiet-hour deferral does not consume send attempts';
end $$;
update public.notification_preferences set timezone='Europe/London',quiet_hours_start='22:00',quiet_hours_end='07:00' where user_id='10000000-0000-4000-8000-000000000001';
do $$ declare d jsonb;begin
 d:=private.notification_push_decision('10000000-0000-4000-8000-000000000001','order_status','2027-03-28T00:30:00Z');assert (d->>'defer_until')::timestamptz='2027-03-28T06:00:00Z'::timestamptz;
 raise notice 'PASS daylight-saving quiet-hour conversion';
end $$;
update public.notification_preferences set timezone='Africa/Lagos',quiet_hours_start=null,quiet_hours_end=null where user_id='10000000-0000-4000-8000-000000000001';
update private.notification_delivery_jobs set status='skipped' where status in('pending','retry','sending');
-- Leave two eligible pending jobs for the separate simultaneous-claimer check.
insert into public.user_notifications(user_id,title,body,kind) values('10000000-0000-4000-8000-000000000001','Synthetic concurrent A','Fixture','order_status'),('10000000-0000-4000-8000-000000000001','Synthetic concurrent B','Fixture','order_status');
