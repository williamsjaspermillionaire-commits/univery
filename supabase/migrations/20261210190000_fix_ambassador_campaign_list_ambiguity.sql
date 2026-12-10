-- Avoid PL/pgSQL output-column collisions in the ambassador campaign listing RPC.
create or replace function public.ambassador_list_my_campaigns()
returns table(
  id uuid,
  name text,
  description text,
  campus_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  reward_kobo bigint,
  status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_campus uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  if not exists(
    select 1
    from public.user_roles ur
    where ur.user_id=v_uid
      and ur.role='influencer'
      and ur.status='approved'
  ) then
    raise exception 'Approved ambassador access required' using errcode='42501';
  end if;

  select p.campus_id into v_campus
  from public.profiles p
  where p.id=v_uid;

  return query
  select c.id,c.name,c.description,ca.name,c.starts_at,c.ends_at,c.reward_kobo,c.status
  from public.ambassador_campaigns c
  left join public.campuses ca on ca.id=c.campus_id
  where c.status='active'
    and c.starts_at<=pg_catalog.now()
    and c.ends_at>pg_catalog.now()
    and (c.campus_id is null or c.campus_id=v_campus)
  order by c.ends_at asc;
end;
$$;

revoke all on function public.ambassador_list_my_campaigns() from public, anon;
grant execute on function public.ambassador_list_my_campaigns() to authenticated;
