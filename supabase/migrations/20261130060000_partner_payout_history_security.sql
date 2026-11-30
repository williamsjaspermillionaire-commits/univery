-- Safe partner payout history access and payout table write lockdown.
revoke all privileges on table public.admin_payouts from anon;
revoke insert, update, delete, truncate, references, trigger on table public.admin_payouts from authenticated;
grant select on table public.admin_payouts to authenticated;

create or replace function public.get_my_payout_history()
returns table(
  id uuid,
  payee_role text,
  amount_kobo bigint,
  status text,
  payment_reference text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path=''
as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  if not exists (
    select 1 from public.user_roles ur
    where ur.user_id=v_uid
      and ur.role::text in ('merchant','rider','influencer')
      and ur.status='approved'
  ) then
    raise exception 'Approved partner role required' using errcode='42501';
  end if;
  return query
    select p.id,p.payee_role,p.amount_kobo,p.status,p.payment_reference,p.created_at,p.updated_at
    from public.admin_payouts p
    where p.payee_id=v_uid
    order by p.created_at desc
    limit 100;
end;
$$;

revoke all on function public.get_my_payout_history() from public,anon;
grant execute on function public.get_my_payout_history() to authenticated;