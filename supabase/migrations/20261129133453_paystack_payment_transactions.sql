create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  customer_id uuid not null references auth.users(id) on delete restrict,
  provider text not null default 'paystack' check (provider = 'paystack'),
  reference text not null unique,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'initializing'
    check (status in ('initializing','initialized','success','failed')),
  authorization_url text,
  access_code text,
  failure_message text,
  expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payment_transactions_order_id_created_at_idx
  on public.payment_transactions(order_id, created_at desc);

create unique index payment_transactions_one_active_per_order_idx
  on public.payment_transactions(order_id)
  where status in ('initializing','initialized');

alter table public.payment_transactions enable row level security;
revoke all on public.payment_transactions from public, anon, authenticated;
grant all on public.payment_transactions to service_role;

create or replace function public.finalize_paystack_payment(p_reference text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.payment_transactions%rowtype;
  v_order public.orders%rowtype;
begin
  if coalesce((current_setting('request.jwt.claims', true)::jsonb ->> 'role'), '') <> 'service_role' then
    raise exception 'Server payment verification required' using errcode = '42501';
  end if;

  select * into v_tx
  from public.payment_transactions
  where reference = p_reference
  for update;
  if not found then raise exception 'Payment reference not found'; end if;

  select * into v_order
  from public.orders
  where id = v_tx.order_id
  for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.customer_id is distinct from v_tx.customer_id then
    raise exception 'Payment customer does not match order';
  end if;
  if v_order.total_kobo is distinct from v_tx.amount_kobo then
    raise exception 'Payment amount does not match order';
  end if;

  if v_tx.status = 'success'
    and v_order.payment_status = 'paid'
    and v_order.status = 'placed' then
    return v_order.id;
  end if;
  if v_tx.status not in ('initializing','initialized') then
    raise exception 'Payment transaction is not active';
  end if;
  if v_order.payment_status <> 'pending' or v_order.status <> 'awaiting_payment' then
    raise exception 'Order is no longer awaiting payment';
  end if;

  update public.orders
  set payment_status = 'paid', status = 'placed',
      updated_at = pg_catalog.statement_timestamp()
  where id = v_order.id;

  update public.payment_transactions
  set status = 'success', paid_at = pg_catalog.statement_timestamp(),
      updated_at = pg_catalog.statement_timestamp(), failure_message = null
  where id = v_tx.id;
  return v_order.id;
end;
$$;

revoke all on function public.finalize_paystack_payment(text) from public, anon, authenticated;
grant execute on function public.finalize_paystack_payment(text) to service_role;
