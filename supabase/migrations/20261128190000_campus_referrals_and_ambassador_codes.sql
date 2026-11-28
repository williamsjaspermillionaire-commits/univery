create table if not exists public.ambassador_referral_codes (
 user_id uuid primary key references auth.users(id) on delete cascade,
 code text not null unique check(code=upper(code) and code ~ '^[A-Z0-9]{5,20}$'),
 is_active boolean not null default true, created_at timestamptz not null default now());
create table if not exists public.referral_reward_rules (
 referred_role text primary key check(referred_role in ('customer','merchant','rider')),
 reward_kobo bigint not null default 0 check(reward_kobo between 0 and 100000000000),
 qualification_event text not null, is_active boolean not null default true, updated_at timestamptz not null default now());
insert into public.referral_reward_rules(referred_role,reward_kobo,qualification_event)
values('customer',0,'first_completed_paid_order'),('merchant',0,'approved_and_first_completed_sale'),('rider',0,'approved_and_first_completed_delivery') on conflict do nothing;
create table if not exists public.referral_attributions (
 id uuid primary key default gen_random_uuid(), referrer_id uuid not null references auth.users(id) on delete restrict,
 referred_user_id uuid not null unique references auth.users(id) on delete cascade, referral_code text not null,
 referred_role text not null check(referred_role in ('customer','merchant','rider')),
 status text not null default 'pending' check(status in ('pending','qualified','paid','rejected')),
 reward_kobo bigint not null default 0 check(reward_kobo>=0), qualified_at timestamptz, paid_at timestamptz,
 qualification_reference text, created_at timestamptz not null default now(), check(referrer_id<>referred_user_id));
create index if not exists referral_attributions_referrer_status_idx on public.referral_attributions(referrer_id,status,created_at desc);
alter table public.ambassador_referral_codes enable row level security;
alter table public.referral_reward_rules enable row level security;
alter table public.referral_attributions enable row level security;
create policy referral_codes_read_self on public.ambassador_referral_codes for select to authenticated using(user_id=(select auth.uid()));
create policy referral_rules_read_active on public.referral_reward_rules for select to authenticated using(is_active);
create policy referral_attributions_read_self on public.referral_attributions for select to authenticated using(referrer_id=(select auth.uid()) or referred_user_id=(select auth.uid()));
revoke insert,update,delete on public.ambassador_referral_codes,public.referral_reward_rules,public.referral_attributions from anon,authenticated;
create or replace function public.get_or_create_ambassador_code() returns text language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=(select auth.uid()); v_code text; v_name text;
begin
 if v_uid is null or not private.is_current_user_active() or not private.has_approved_role('influencer'::public.univery_role) then raise exception 'Approved ambassador access required' using errcode='42501'; end if;
 select code into v_code from public.ambassador_referral_codes where user_id=v_uid;
 if v_code is not null then return v_code; end if;
 select upper(regexp_replace(coalesce(full_name,'AMBASSADOR'),'[^A-Za-z0-9]','','g')) into v_name from public.profiles where id=v_uid;
 v_name:=left(coalesce(nullif(v_name,''),'AMBASSADOR'),8);
 loop v_code:=v_name||upper(substr(encode(gen_random_bytes(4),'hex'),1,6)); exit when not exists(select 1 from public.ambassador_referral_codes where code=v_code); end loop;
 insert into public.ambassador_referral_codes(user_id,code) values(v_uid,v_code) on conflict(user_id) do nothing;
 select code into v_code from public.ambassador_referral_codes where user_id=v_uid; return v_code;
end; $$;
revoke all on function public.get_or_create_ambassador_code() from public,anon;
grant execute on function public.get_or_create_ambassador_code() to authenticated;
create or replace function public.submit_signup_referral(p_code text,p_role text) returns void language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=(select auth.uid()); v_referrer uuid; v_code text; v_university uuid; v_campus uuid;
begin
 if v_uid is null or not private.is_current_user_active() then raise exception 'Active sign-in required' using errcode='42501'; end if;
 if p_role not in ('customer','merchant','rider') then raise exception 'Choose customer, merchant or rider'; end if;
 if p_role<>'customer' then
  select university_id,campus_id into v_university,v_campus from public.profiles where id=v_uid;
  if v_university is null or v_campus is null then raise exception 'Finish campus setup first'; end if;
  insert into public.role_applications(user_id,role,university_id,campus_id) values(v_uid,p_role::public.univery_role,v_university,v_campus) on conflict do nothing;
 end if;
 if nullif(trim(p_code),'') is null then return; end if;
 select user_id,code into v_referrer,v_code from public.ambassador_referral_codes where upper(code)=upper(trim(p_code)) and is_active;
 if v_referrer is null then raise exception 'Referral code is invalid or inactive'; end if;
 if v_referrer=v_uid then raise exception 'You cannot use your own referral code'; end if;
 insert into public.referral_attributions(referrer_id,referred_user_id,referral_code,referred_role,reward_kobo)
 select v_referrer,v_uid,v_code,p_role,r.reward_kobo from public.referral_reward_rules r where r.referred_role=p_role and r.is_active
 on conflict(referred_user_id) do nothing;
end; $$;
revoke all on function public.submit_signup_referral(text,text) from public,anon;
grant execute on function public.submit_signup_referral(text,text) to authenticated;
create or replace function private.qualify_order_referrals() returns trigger language plpgsql security definer set search_path='' as $$
declare v_owner uuid;
begin
 if new.status='completed' and new.payment_status='paid' and (old.status is distinct from new.status or old.payment_status is distinct from new.payment_status) then
  update public.referral_attributions set status='qualified',qualified_at=now(),qualification_reference=new.id::text where status='pending' and referred_role='customer' and referred_user_id=new.customer_id;
  select owner_id into v_owner from public.merchant_businesses where id=new.business_id;
  update public.referral_attributions set status='qualified',qualified_at=now(),qualification_reference=new.id::text where status='pending' and referred_role='merchant' and referred_user_id=v_owner;
 end if; return new;
end; $$;
drop trigger if exists orders_qualify_referrals on public.orders;
create trigger orders_qualify_referrals after update of status,payment_status on public.orders for each row execute function private.qualify_order_referrals();
revoke all on function private.qualify_order_referrals() from public,anon,authenticated;