-- Disambiguate the auth user lookup from the RETURNS TABLE output column id.
create or replace function public.admin_list_ambassador_campaigns()
returns table(
  id uuid,
  name text,
  description text,
  campus_id uuid,
  campus_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  reward_kobo bigint,
  status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owner boolean;
  v_admin boolean;
  v_permission boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  select lower(coalesce(u.email,''))='williamsjaspermillionaire@gmail.com'
  into v_owner
  from auth.users u
  where u.id=v_uid;

  select exists(
    select 1 from public.user_roles ur
    where ur.user_id=v_uid and ur.role='admin' and ur.status='approved'
  ) into v_admin;

  select exists(
    select 1 from public.admin_staff_permissions p
    where p.user_id=v_uid and p.permission in ('influencers','*')
  ) into v_permission;

  if not coalesce(v_owner,false) and not (v_admin and v_permission) then
    raise exception 'Influencer campaign permission required' using errcode='42501';
  end if;

  return query
  select c.id,c.name,c.description,c.campus_id,ca.name,c.starts_at,c.ends_at,
         c.reward_kobo,c.status,c.created_at
  from public.ambassador_campaigns c
  left join public.campuses ca on ca.id=c.campus_id
  order by c.created_at desc;
end;
$$;

revoke all on function public.admin_list_ambassador_campaigns() from public, anon;
grant execute on function public.admin_list_ambassador_campaigns() to authenticated;
