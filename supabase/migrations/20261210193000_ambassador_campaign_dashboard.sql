create table if not exists public.ambassador_campaigns (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(btrim(name)) between 3 and 120),
 description text not null check (length(btrim(description)) between 10 and 3000),
 campus_id uuid references public.campuses(id) on delete restrict,
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 reward_kobo bigint not null default 0 check (reward_kobo between 0 and 100000000000),
 status text not null default 'draft' check (status in ('draft','active','paused','ended')),
 created_by uuid references auth.users(id) on delete set null default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (ends_at>starts_at)
);
alter table public.ambassador_campaigns enable row level security;

create or replace function public.admin_list_ambassador_campaigns()
returns table(id uuid,name text,description text,campus_id uuid,campus_name text,starts_at timestamptz,ends_at timestamptz,reward_kobo bigint,status text,created_at timestamptz)
language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_owner boolean; v_admin boolean; v_permission boolean;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select lower(coalesce(email,''))='williamsjaspermillionaire@gmail.com' into v_owner from auth.users where id=v_uid;
 select exists(select 1 from public.user_roles where user_id=v_uid and role='admin' and status='approved') into v_admin;
 select exists(select 1 from public.admin_staff_permissions where user_id=v_uid and permission in ('influencers','*')) into v_permission;
 if not coalesce(v_owner,false) and not (v_admin and v_permission) then raise exception 'Influencer campaign permission required' using errcode='42501'; end if;
 return query select c.id,c.name,c.description,c.campus_id,ca.name,c.starts_at,c.ends_at,c.reward_kobo,c.status,c.created_at
 from public.ambassador_campaigns c left join public.campuses ca on ca.id=c.campus_id order by c.created_at desc;
end $$;
revoke all on function public.admin_list_ambassador_campaigns() from public,anon,authenticated;
grant execute on function public.admin_list_ambassador_campaigns() to authenticated;

create or replace function public.admin_save_ambassador_campaign(p_campaign_id uuid,p_name text,p_description text,p_campus_id uuid,p_starts_at timestamptz,p_ends_at timestamptz,p_reward_kobo bigint,p_status text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_owner boolean; v_admin boolean; v_permission boolean; v_id uuid; v_before jsonb;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select lower(coalesce(email,''))='williamsjaspermillionaire@gmail.com' into v_owner from auth.users where id=v_uid;
 select exists(select 1 from public.user_roles where user_id=v_uid and role='admin' and status='approved') into v_admin;
 select exists(select 1 from public.admin_staff_permissions where user_id=v_uid and permission in ('influencers','*')) into v_permission;
 if not coalesce(v_owner,false) and not (v_admin and v_permission) then raise exception 'Influencer campaign permission required' using errcode='42501'; end if;
 if p_name is null or length(btrim(p_name)) not between 3 and 120 or p_description is null or length(btrim(p_description)) not between 10 and 3000 then raise exception 'Enter a campaign name and a 10–3,000 character description'; end if;
 if p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at then raise exception 'Campaign end must be after its start'; end if;
 if p_reward_kobo is null or p_reward_kobo<0 or p_reward_kobo>100000000000 then raise exception 'Invalid campaign reward amount'; end if;
 if p_status not in ('draft','active','paused','ended') then raise exception 'Invalid campaign status'; end if;
 if p_campus_id is not null and not exists(select 1 from public.campuses where id=p_campus_id and is_active) then raise exception 'Choose an active campus'; end if;
 if p_campaign_id is null then
  insert into public.ambassador_campaigns(name,description,campus_id,starts_at,ends_at,reward_kobo,status,created_by)
  values(btrim(p_name),btrim(p_description),p_campus_id,p_starts_at,p_ends_at,p_reward_kobo,p_status,v_uid) returning id into v_id;
 else
  select pg_catalog.to_jsonb(c) into v_before from public.ambassador_campaigns c where c.id=p_campaign_id for update;
  if not found then raise exception 'Campaign not found'; end if;
  update public.ambassador_campaigns set name=btrim(p_name),description=btrim(p_description),campus_id=p_campus_id,starts_at=p_starts_at,ends_at=p_ends_at,reward_kobo=p_reward_kobo,status=p_status,updated_at=pg_catalog.now() where id=p_campaign_id returning id into v_id;
 end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
 values(v_uid,'ambassador_campaign.saved','ambassador_campaigns',v_id::text,v_before,pg_catalog.jsonb_build_object('name',btrim(p_name),'campus_id',p_campus_id,'status',p_status,'reward_kobo',p_reward_kobo));
 return v_id;
end $$;
revoke all on function public.admin_save_ambassador_campaign(uuid,text,text,uuid,timestamptz,timestamptz,bigint,text) from public,anon,authenticated;
grant execute on function public.admin_save_ambassador_campaign(uuid,text,text,uuid,timestamptz,timestamptz,bigint,text) to authenticated;

create or replace function public.ambassador_list_my_campaigns()
returns table(id uuid,name text,description text,campus_name text,starts_at timestamptz,ends_at timestamptz,reward_kobo bigint,status text)
language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_campus uuid;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if not exists(select 1 from public.user_roles where user_id=v_uid and role='influencer' and status='approved') then raise exception 'Approved ambassador access required' using errcode='42501'; end if;
 select campus_id into v_campus from public.profiles where id=v_uid;
 return query select c.id,c.name,c.description,ca.name,c.starts_at,c.ends_at,c.reward_kobo,c.status
 from public.ambassador_campaigns c left join public.campuses ca on ca.id=c.campus_id
 where c.status='active' and c.starts_at<=pg_catalog.now() and c.ends_at>pg_catalog.now()
 and (c.campus_id is null or c.campus_id=v_campus) order by c.ends_at asc;
end $$;
revoke all on function public.ambassador_list_my_campaigns() from public,anon,authenticated;
grant execute on function public.ambassador_list_my_campaigns() to authenticated;