-- Expose a restricted, read-only payment ledger to finance-authorized admins.
-- Never return Paystack authorization URLs, access codes, or raw provider payloads.
create or replace function public.admin_list_payment_transactions(p_limit integer default 200)
returns table (
  payment_id uuid,
  order_id uuid,
  customer_id uuid,
  reference text,
  amount_kobo bigint,
  currency text,
  provider text,
  status text,
  created_at timestamptz,
  paid_at timestamptz
)
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not private.has_admin_permission('finance') then
    raise exception 'Finance permission required' using errcode = '42501';
  end if;

  return query
  select
    pt.id,
    pt.order_id,
    pt.customer_id,
    pt.reference,
    pt.amount_kobo,
    pt.currency,
    pt.provider,
    pt.status,
    pt.created_at,
    pt.paid_at
  from public.payment_transactions as pt
  order by pt.created_at desc
  limit pg_catalog.least(pg_catalog.greatest(coalesce(p_limit, 200), 1), 500);
end;
$function$;

revoke all on function public.admin_list_payment_transactions(integer) from public;
revoke execute on function public.admin_list_payment_transactions(integer) from anon;
grant execute on function public.admin_list_payment_transactions(integer) to authenticated;
