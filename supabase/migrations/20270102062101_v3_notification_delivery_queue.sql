-- Durable web-push delivery. Disabled until an authenticated, configured sender reports readiness.
-- Existing inbox events remain the source of truth; no historical notifications are backfilled.
grant usage on schema private to service_role;
alter table public.push_subscriptions add column if not exists disabled_at timestamptz;
create table if not exists public.notification_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 order_updates boolean not null default true, delivery_updates boolean not null default true,
 promotions boolean not null default false, referrals boolean not null default true,
 chat_messages boolean not null default true, email_enabled boolean not null default true,
 push_enabled boolean not null default false, quiet_hours_start time, quiet_hours_end time,
 timezone text not null default 'Africa/Lagos', updated_at timestamptz not null default now()
);
alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from anon;
grant select,insert,update on public.notification_preferences to authenticated;
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='notification_preferences' and policyname='v3 own preference reads') then
  create policy "v3 own preference reads" on public.notification_preferences for select to authenticated using(user_id=(select auth.uid()));
  create policy "v3 own preference inserts" on public.notification_preferences for insert to authenticated with check(user_id=(select auth.uid()));
  create policy "v3 own preference updates" on public.notification_preferences for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
  create policy "v3 active preference owner" on public.notification_preferences as restrictive for all to authenticated
    using(user_id=(select auth.uid()) and (select private.is_current_user_active()))
    with check(user_id=(select auth.uid()) and (select private.is_current_user_active()));
 end if;
end $$;

create table private.notification_delivery_jobs (
 id uuid primary key default gen_random_uuid(),
 notification_id uuid not null references public.user_notifications(id) on delete cascade,
 subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in('pending','sending','retry','sent','skipped','failed')),
 attempts integer not null default 0 check(attempts between 0 and 5),
 available_at timestamptz not null default now(), lease_id uuid, lease_until timestamptz,
 last_error_code text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 sent_at timestamptz,
 unique(notification_id,subscription_id)
);
alter table private.notification_delivery_jobs enable row level security;
revoke all on private.notification_delivery_jobs from public,anon,authenticated;
create index notification_jobs_due_idx on private.notification_delivery_jobs(available_at,created_at) where status in('pending','retry','sending');
create index notification_jobs_owner_idx on private.notification_delivery_jobs(user_id,created_at desc);
create table private.notification_sender_health (
 singleton boolean primary key default true check(singleton), ready boolean not null default false,
 project_id text, last_heartbeat_at timestamptz, last_error_code text
);
alter table private.notification_sender_health enable row level security;
revoke all on private.notification_sender_health from public,anon,authenticated;
insert into private.notification_sender_health(singleton) values(true);

-- Returns a delivery decision without exposing preferences or device tokens to other users.
create function private.notification_push_decision(p_user_id uuid,p_kind text,p_at timestamptz)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.notification_preferences%rowtype; v_local timestamp; v_end timestamp; v_time time;
begin
 if not exists(select 1 from public.profiles pr join auth.users u on u.id=pr.id where pr.id=p_user_id and pr.suspended_at is null and pr.onboarding_completed_at is not null and u.email_confirmed_at is not null) then
  return jsonb_build_object('allowed',false,'reason','ACCOUNT_UNAVAILABLE');
 end if;
 select * into p from public.notification_preferences where user_id=p_user_id;
 if not found or p.push_enabled is not true then return jsonb_build_object('allowed',false,'reason','PREFERENCE_DISABLED');end if;
 if (p_kind like 'order%' or p_kind like 'payment%') and p.order_updates is not true
 or (p_kind like 'delivery%' or p_kind like 'rider%') and p.delivery_updates is not true
 or (p_kind like 'promo%' or p_kind like 'marketing%') and p.promotions is not true
 or (p_kind like 'referral%') and p.referrals is not true
 or (p_kind like 'chat%' or p_kind like 'message%') and p.chat_messages is not true then
  return jsonb_build_object('allowed',false,'reason','CATEGORY_DISABLED');
 end if;
 if p.quiet_hours_start is null and p.quiet_hours_end is null then return jsonb_build_object('allowed',true);end if;
 if p.quiet_hours_start is null or p.quiet_hours_end is null or not exists(select 1 from pg_catalog.pg_timezone_names where name=p.timezone) then
  return jsonb_build_object('allowed',false,'reason','INVALID_PREFERENCES');
 end if;
 v_local:=p_at at time zone p.timezone; v_time:=v_local::time;
 if p.quiet_hours_start=p.quiet_hours_end then
  return jsonb_build_object('allowed',false,'reason','QUIET_HOURS','defer_until',p_at+interval '1 day');
 end if;
 if (p.quiet_hours_start<p.quiet_hours_end and v_time>=p.quiet_hours_start and v_time<p.quiet_hours_end)
 or (p.quiet_hours_start>p.quiet_hours_end and (v_time>=p.quiet_hours_start or v_time<p.quiet_hours_end)) then
  v_end:=v_local::date+p.quiet_hours_end;
  if v_end<=v_local then v_end:=v_end+interval '1 day';end if;
  return jsonb_build_object('allowed',false,'reason','QUIET_HOURS','defer_until',v_end at time zone p.timezone);
 end if;
 return jsonb_build_object('allowed',true);
end $$;
revoke all on function private.notification_push_decision(uuid,text,timestamptz) from public,anon,authenticated;

create function private.enqueue_notification_push() returns trigger language plpgsql security definer set search_path='' as $$
begin
 -- New inbox event per device; client users cannot write inbox events or jobs.
 insert into private.notification_delivery_jobs(notification_id,subscription_id,user_id)
 select new.id,s.id,new.user_id from public.push_subscriptions s
 where s.user_id=new.user_id and s.disabled_at is null and s.platform='web' and exists(select 1 from public.notification_preferences p where p.user_id=new.user_id and p.push_enabled)
 on conflict(notification_id,subscription_id) do nothing;
 return new;
end $$;
revoke all on function private.enqueue_notification_push() from public,anon,authenticated;
create trigger enqueue_notification_push after insert on public.user_notifications for each row execute function private.enqueue_notification_push();

create function private.record_notification_sender_health(p_ready boolean,p_project_id text,p_error_code text default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 update private.notification_sender_health set ready=p_ready,
 project_id=case when p_project_id ~ '^[a-z][a-z0-9-]{4,28}[a-z0-9]$' then p_project_id else null end,
 last_heartbeat_at=now(), last_error_code=case when p_error_code is null then null else 'SENDER_UNAVAILABLE' end where singleton;
end $$;
revoke all on function private.record_notification_sender_health(boolean,text,text) from public,anon,authenticated;
grant execute on function private.record_notification_sender_health(boolean,text,text) to service_role;
create function public.record_notification_sender_health(p_ready boolean,p_project_id text,p_error_code text default null)
returns void language sql security invoker set search_path='' as $$select private.record_notification_sender_health(p_ready,p_project_id,p_error_code)$$;
revoke all on function public.record_notification_sender_health(boolean,text,text) from public,anon,authenticated;
grant execute on function public.record_notification_sender_health(boolean,text,text) to service_role;

create function private.claim_notification_delivery_jobs(p_limit integer default 20)
returns table(job_id uuid,lease_id uuid,notification_id uuid,subscription_id uuid,device_token text,kind text,attempt integer)
language plpgsql security definer set search_path='' as $$
declare j record; d jsonb; v_lease uuid; v_returned integer:=0;
begin
 if not exists(select 1 from private.notification_sender_health where singleton and ready and last_heartbeat_at>now()-interval '5 minutes') then return;end if;
 for j in
  select q.id,q.notification_id,q.subscription_id,q.user_id,q.attempts,n.kind,n.created_at as event_created_at,s.token
  from private.notification_delivery_jobs q join public.user_notifications n on n.id=q.notification_id
  join public.push_subscriptions s on s.id=q.subscription_id and s.user_id=q.user_id and s.disabled_at is null and s.platform='web'
  where ((q.status in('pending','retry') and q.available_at<=now()) or (q.status='sending' and q.lease_until<now()))
  order by q.created_at,q.id for update of q skip locked limit greatest(1,least(coalesce(p_limit,20),50))
 loop
  if j.event_created_at<now()-interval '24 hours' or j.attempts>=5 then
   update private.notification_delivery_jobs set status=case when j.attempts>=5 then 'failed' else 'skipped' end,
    last_error_code=case when j.attempts>=5 then 'ATTEMPTS_EXHAUSTED' else 'EXPIRED' end,updated_at=now(),lease_id=null,lease_until=null where id=j.id;
   continue;
  end if;
  d:=private.notification_push_decision(j.user_id,j.kind,now());
  if not coalesce((d->>'allowed')::boolean,false) then
   update private.notification_delivery_jobs set status=case when d->>'defer_until' is not null then 'retry' else 'skipped' end,
    available_at=coalesce((d->>'defer_until')::timestamptz,available_at),last_error_code=d->>'reason',updated_at=now(),lease_id=null,lease_until=null where id=j.id;
   continue;
  end if;
  v_lease:=gen_random_uuid();
  update private.notification_delivery_jobs set status='sending',attempts=attempts+1,lease_id=v_lease,lease_until=now()+interval '3 minutes',updated_at=now() where id=j.id;
  job_id:=j.id;lease_id:=v_lease;notification_id:=j.notification_id;subscription_id:=j.subscription_id;device_token:=j.token;kind:=j.kind;attempt:=j.attempts+1;
  return next;v_returned:=v_returned+1;
  exit when v_returned>=greatest(1,least(coalesce(p_limit,20),50));
 end loop;
end $$;
revoke all on function private.claim_notification_delivery_jobs(integer) from public,anon,authenticated;
grant execute on function private.claim_notification_delivery_jobs(integer) to service_role;
create function public.claim_notification_delivery_jobs(p_limit integer default 20)
returns table(job_id uuid,lease_id uuid,notification_id uuid,subscription_id uuid,device_token text,kind text,attempt integer)
language sql security invoker set search_path='' as $$select * from private.claim_notification_delivery_jobs(p_limit)$$;
revoke all on function public.claim_notification_delivery_jobs(integer) from public,anon,authenticated;
grant execute on function public.claim_notification_delivery_jobs(integer) to service_role;

create function private.authorize_notification_delivery_job(p_job_id uuid,p_lease_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare j record;
begin
 select q.user_id,n.kind into j from private.notification_delivery_jobs q
 join public.user_notifications n on n.id=q.notification_id
 join public.push_subscriptions s on s.id=q.subscription_id and s.user_id=q.user_id and s.disabled_at is null and s.platform='web'
 where q.id=p_job_id and q.lease_id=p_lease_id and q.status='sending' and q.lease_until>now();
 if not found then return jsonb_build_object('allowed',false,'reason','PREFERENCE_DISABLED');end if;
 return private.notification_push_decision(j.user_id,j.kind,now());
end $$;
revoke all on function private.authorize_notification_delivery_job(uuid,uuid) from public,anon,authenticated;
grant execute on function private.authorize_notification_delivery_job(uuid,uuid) to service_role;
create function public.authorize_notification_delivery_job(p_job_id uuid,p_lease_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$select private.authorize_notification_delivery_job(p_job_id,p_lease_id)$$;
revoke all on function public.authorize_notification_delivery_job(uuid,uuid) from public,anon,authenticated;
grant execute on function public.authorize_notification_delivery_job(uuid,uuid) to service_role;

create function private.settle_notification_delivery_job(p_job_id uuid,p_lease_id uuid,p_outcome text,p_error_code text default null,p_delay_seconds integer default 30)
returns boolean language plpgsql security definer set search_path='' as $$
declare q private.notification_delivery_jobs%rowtype; v_code text;
begin
 if p_outcome not in('sent','retry','failed','skipped') then raise exception 'Invalid delivery outcome' using errcode='22023';end if;
 v_code:=case when p_error_code in('UNREGISTERED','INVALID_ARGUMENT','UNAVAILABLE','RESOURCE_EXHAUSTED','AUTH_ERROR','NETWORK_ERROR','PREFERENCE_DISABLED','CATEGORY_DISABLED','ACCOUNT_UNAVAILABLE','INVALID_PREFERENCES','QUIET_HOURS','EXPIRED') then p_error_code when p_error_code is null then null else 'DELIVERY_ERROR' end;
 select * into q from private.notification_delivery_jobs where id=p_job_id and status='sending' and lease_id=p_lease_id for update;
 if not found then return false;end if;
 update private.notification_delivery_jobs set
  status=case when p_outcome='retry' and attempts>=5 and v_code is distinct from 'QUIET_HOURS' then 'failed' else p_outcome end,
  attempts=case when v_code='QUIET_HOURS' then greatest(attempts-1,0) else attempts end,
  available_at=case when p_outcome='retry' then now()+make_interval(secs=>greatest(5,least(coalesce(p_delay_seconds,30),3600))) else available_at end,
  sent_at=case when p_outcome='sent' then now() else null end,last_error_code=v_code,updated_at=now(),lease_id=null,lease_until=null
 where id=q.id;
 if v_code='UNREGISTERED' then
  update public.push_subscriptions set disabled_at=now() where id=q.subscription_id;
  update private.notification_delivery_jobs set status='skipped',last_error_code='UNREGISTERED',updated_at=now() where subscription_id=q.subscription_id and status in('pending','retry');
 end if;
 return true;
end $$;
revoke all on function private.settle_notification_delivery_job(uuid,uuid,text,text,integer) from public,anon,authenticated;
grant execute on function private.settle_notification_delivery_job(uuid,uuid,text,text,integer) to service_role;
create function public.settle_notification_delivery_job(p_job_id uuid,p_lease_id uuid,p_outcome text,p_error_code text default null,p_delay_seconds integer default 30)
returns boolean language sql security invoker set search_path='' as $$select private.settle_notification_delivery_job(p_job_id,p_lease_id,p_outcome,p_error_code,p_delay_seconds)$$;
revoke all on function public.settle_notification_delivery_job(uuid,uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.settle_notification_delivery_job(uuid,uuid,text,text,integer) to service_role;

create function private.my_push_delivery_status() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=(select auth.uid());h private.notification_sender_health%rowtype;v_consent boolean;
begin
 if u is null or (select private.is_current_user_active()) is not true then raise exception 'Sign in to manage notifications' using errcode='42501';end if;
 select * into h from private.notification_sender_health where singleton;
 select push_enabled into v_consent from public.notification_preferences where user_id=u;
 return jsonb_build_object('consented',coalesce(v_consent,false),
  'delivery_enabled',coalesce(h.ready and h.last_heartbeat_at>now()-interval '5 minutes',false),
  'project_id',h.project_id,'last_worker_seen',h.last_heartbeat_at,
  'device_count',(select count(*) from public.push_subscriptions where user_id=u and disabled_at is null),
  'pending_count',(select count(*) from private.notification_delivery_jobs where user_id=u and status in('pending','retry','sending')),
  'failed_count',(select count(*) from private.notification_delivery_jobs where user_id=u and status='failed'),
  'last_accepted_at',(select max(sent_at) from private.notification_delivery_jobs where user_id=u and status='sent'));
end $$;
revoke all on function private.my_push_delivery_status() from public,anon;
grant execute on function private.my_push_delivery_status() to authenticated;
create function public.get_my_push_delivery_status() returns jsonb language sql stable security invoker set search_path='' as $$select private.my_push_delivery_status()$$;
revoke all on function public.get_my_push_delivery_status() from public,anon;
grant execute on function public.get_my_push_delivery_status() to authenticated;
