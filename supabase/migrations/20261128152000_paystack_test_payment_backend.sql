-- UNIVERY Paystack test-mode payment records and server-only reconciliation.
-- This migration deliberately does not enable checkout in the browser. A payment
-- may reach `paid` only through the service-role reconciliation function after
-- a Paystack server-side verification response has been checked.

create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  customer_id uuid not null references auth.users(id) on delete restrict,
  provider text not null default 'paystack' check (provider = 'paystack'),
  reference text not null unique check (reference ~ '^unv_[A-Za-z0-9._=-]{20,80}$'),
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'initializing' check (status in (
    'initializing', 'pending', 'success', 'failed', 'abandoned'
  )),
  provider_transaction_id text check (
    provider_transaction_id is null or length(provider_transaction_id) between 1 and 80
  ),
  provider_status text check (provider_status is null or length(provider_status) between 1 and 80),
  authorization_url text check (
    authorization_url is null or authorization_url ~ '^https://checkout\.paystack\.com/[A-Za-z0-9_-]+$'
  ),
  gateway_response text check (gateway_response is null or length(gateway_response) <= 500),
  failure_code text check (failure_code is null or length(failure_code) <= 120),
  verified_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint payment_transactions_order_customer_unique unique (id, order_id, customer_id)
);

create unique index payment_transactions_one_active_order_idx
  on public.payment_transactions (order_id)
  where status in ('initializing', 'pending');
create index payment_transactions_customer_created_idx
  on public.payment_transactions (customer_id, created_at desc);
create index payment_transactions_provider_transaction_idx
  on public.payment_transactions (provider, provider_transaction_id)
  where provider_transaction_id is not null;

create table public.payment_webhook_events (
  id bigint generated always as identity primary key,
  provider text not null default 'paystack' check (provider = 'paystack'),
  event_key text not null check (length(event_key) between 8 and 220),
  event_type text not null check (length(event_type) between 2 and 80),
  payload_sha256 text not null check (payload_sha256 ~ '^[a-f0-9]{64}$'),
  attempts integer not null default 1 check (attempts between 1 and 1000),
  received_at timestamptz not null default statement_timestamp(),
  processing_started_at timestamptz,
  processed_at timestamptz,
  result text check (result is null or length(result) <= 80),
  last_error text check (last_error is null or length(last_error) <= 300),
  constraint payment_webhook_events_provider_key_unique unique (provider, event_key)
);

create index payment_webhook_events_retry_idx
  on public.payment_webhook_events (provider, processed_at, processing_started_at)
  where processed_at is null;

create trigger payment_transactions_set_updated_at
before update on public.payment_transactions
for each row execute function private.commerce_set_updated_at();

create or replace function private.require_service_role()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.require_service_role() from public, anon, authenticated;

create or replace function public.start_paystack_payment(p_order_id uuid)
returns table (
  payment_id uuid,
  reference text,
  amount_kobo bigint,
  customer_email text,
  should_initialize boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_order public.orders%rowtype;
  v_payment public.payment_transactions%rowtype;
  v_email text;
begin
  if v_user_id is null
    or not private.is_current_user_active()
    or not private.has_approved_role('customer'::public.univery_role) then
    raise exception 'Active customer access required' using errcode = '42501';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id and customer_id = v_user_id
  for update;
  if not found then
    raise exception 'Pending order not found' using errcode = '42501';
  end if;
  if v_order.status <> 'awaiting_payment' or v_order.payment_status <> 'pending' then
    raise exception 'This order is not awaiting payment';
  end if;
  if v_order.payment_expires_at <= statement_timestamp() then
    raise exception 'This payment window has expired';
  end if;

  select * into v_payment
  from public.payment_transactions
  where order_id = v_order.id and status in ('initializing', 'pending')
  order by created_at desc
  limit 1
  for update;

  if found then
    if v_payment.status = 'initializing'
      and v_payment.created_at < statement_timestamp() - interval '2 minutes' then
      update public.payment_transactions
      set status = 'failed',
          failure_code = 'initialization_timeout',
          verified_at = statement_timestamp()
      where id = v_payment.id;
    else
      select u.email into v_email
      from auth.users as u
      where u.id = v_user_id and u.email_confirmed_at is not null;
      if v_email is null then
        raise exception 'Verified email address required' using errcode = '42501';
      end if;
      return query select v_payment.id, v_payment.reference, v_payment.amount_kobo, v_email, false;
      return;
    end if;
  end if;

  select u.email into v_email
  from auth.users as u
  where u.id = v_user_id and u.email_confirmed_at is not null;
  if v_email is null then
    raise exception 'Verified email address required' using errcode = '42501';
  end if;

  insert into public.payment_transactions (
    order_id, customer_id, reference, amount_kobo, currency, status
  ) values (
    v_order.id,
    v_user_id,
    'unv_' || replace(gen_random_uuid()::text, '-', ''),
    v_order.total_kobo,
    'NGN',
    'initializing'
  )
  returning * into v_payment;

  return query select v_payment.id, v_payment.reference, v_payment.amount_kobo, v_email, true;
end;
$$;
revoke all on function public.start_paystack_payment(uuid) from public, anon;
grant execute on function public.start_paystack_payment(uuid) to authenticated;

create or replace function public.record_paystack_initialization(
  p_reference text,
  p_authorization_url text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payment_transactions%rowtype;
begin
  perform private.require_service_role();
  if p_reference is null or p_reference !~ '^unv_[A-Za-z0-9._=-]{20,80}$'
    or p_authorization_url is null
    or p_authorization_url !~ '^https://checkout\.paystack\.com/[A-Za-z0-9_-]+$' then
    raise exception 'Invalid payment initialization data';
  end if;

  select * into v_payment
  from public.payment_transactions
  where reference = p_reference
  for update;
  if not found then
    raise exception 'Payment transaction not found';
  end if;
  if v_payment.status = 'pending' and v_payment.authorization_url = p_authorization_url then
    return;
  end if;
  if v_payment.status <> 'initializing' then
    raise exception 'Payment transaction cannot be initialized from its current state';
  end if;

  update public.payment_transactions
  set status = 'pending',
      authorization_url = p_authorization_url,
      failure_code = null
  where id = v_payment.id;
end;
$$;
revoke all on function public.record_paystack_initialization(text, text) from public, anon, authenticated;
grant execute on function public.record_paystack_initialization(text, text) to service_role;

create or replace function public.fail_paystack_initialization(
  p_reference text,
  p_failure_code text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_service_role();
  if p_reference is null or p_reference !~ '^unv_[A-Za-z0-9._=-]{20,80}$'
    or p_failure_code is null or p_failure_code !~ '^[a-z0-9_]{2,120}$' then
    raise exception 'Invalid payment failure data';
  end if;
  update public.payment_transactions
  set status = 'failed',
      failure_code = p_failure_code,
      verified_at = statement_timestamp()
  where reference = p_reference and status = 'initializing';
end;
$$;
revoke all on function public.fail_paystack_initialization(text, text) from public, anon, authenticated;
grant execute on function public.fail_paystack_initialization(text, text) to service_role;

create or replace function public.claim_paystack_webhook_event(
  p_event_key text,
  p_event_type text,
  p_payload_sha256 text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claimed boolean := false;
begin
  perform private.require_service_role();
  if p_event_key is null or length(p_event_key) not between 8 and 220
    or p_event_type is null or length(p_event_type) not between 2 and 80
    or p_payload_sha256 is null or p_payload_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid webhook event data';
  end if;

  insert into public.payment_webhook_events as e (
    provider, event_key, event_type, payload_sha256, processing_started_at
  ) values (
    'paystack', p_event_key, p_event_type, p_payload_sha256, statement_timestamp()
  )
  on conflict (provider, event_key) do update
    set attempts = e.attempts + 1,
        received_at = statement_timestamp(),
        processing_started_at = statement_timestamp(),
        last_error = null
    where e.processed_at is null
      and (
        e.processing_started_at is null
        or e.processing_started_at < statement_timestamp() - interval '5 minutes'
      )
  returning true into v_claimed;

  return coalesce(v_claimed, false);
end;
$$;
revoke all on function public.claim_paystack_webhook_event(text, text, text) from public, anon, authenticated;
grant execute on function public.claim_paystack_webhook_event(text, text, text) to service_role;

create or replace function public.complete_paystack_webhook_event(
  p_event_key text,
  p_result text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_service_role();
  if p_event_key is null or length(p_event_key) not between 8 and 220
    or p_result is null or p_result !~ '^[a-z_]{2,80}$' then
    raise exception 'Invalid webhook completion data';
  end if;
  update public.payment_webhook_events
  set processed_at = statement_timestamp(),
      processing_started_at = null,
      result = p_result,
      last_error = null
  where provider = 'paystack' and event_key = p_event_key;
end;
$$;
revoke all on function public.complete_paystack_webhook_event(text, text) from public, anon, authenticated;
grant execute on function public.complete_paystack_webhook_event(text, text) to service_role;

create or replace function public.fail_paystack_webhook_event(
  p_event_key text,
  p_error_code text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_service_role();
  if p_event_key is null or length(p_event_key) not between 8 and 220
    or p_error_code is null or p_error_code !~ '^[a-z0-9_]{2,120}$' then
    raise exception 'Invalid webhook failure data';
  end if;
  update public.payment_webhook_events
  set processing_started_at = null,
      last_error = p_error_code
  where provider = 'paystack' and event_key = p_event_key and processed_at is null;
end;
$$;
revoke all on function public.fail_paystack_webhook_event(text, text) from public, anon, authenticated;
grant execute on function public.fail_paystack_webhook_event(text, text) to service_role;

create or replace function public.reconcile_paystack_payment(
  p_reference text,
  p_provider_transaction_id text,
  p_provider_status text,
  p_amount_kobo bigint,
  p_currency text,
  p_paid_at timestamptz default null,
  p_gateway_response text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payment_transactions%rowtype;
  v_order public.orders%rowtype;
begin
  perform private.require_service_role();
  if p_reference is null or p_reference !~ '^unv_[A-Za-z0-9._=-]{20,80}$'
    or p_provider_transaction_id is null or length(p_provider_transaction_id) not between 1 and 80
    or p_provider_status not in ('success', 'failed', 'abandoned', 'pending')
    or p_amount_kobo is null or p_amount_kobo < 1
    or p_currency <> 'NGN'
    or (p_gateway_response is not null and length(p_gateway_response) > 500) then
    raise exception 'Invalid verified payment data';
  end if;

  select * into v_payment
  from public.payment_transactions
  where reference = p_reference
  for update;
  if not found then
    raise exception 'Payment transaction not found';
  end if;
  if v_payment.amount_kobo <> p_amount_kobo or v_payment.currency <> p_currency then
    raise exception 'Verified payment amount or currency did not match the order' using errcode = '22000';
  end if;
  if v_payment.status = 'success' then
    if v_payment.provider_transaction_id = p_provider_transaction_id then
      return 'already_paid';
    end if;
    raise exception 'Payment reference was already completed by another transaction' using errcode = '22000';
  end if;

  select * into v_order
  from public.orders
  where id = v_payment.order_id
  for update;
  if not found then
    raise exception 'Order not found';
  end if;

  if p_provider_status = 'success' then
    if p_paid_at is null or p_paid_at > v_order.payment_expires_at then
      raise exception 'Verified payment was outside the permitted payment window' using errcode = '22000';
    end if;
    if v_order.status <> 'awaiting_payment' or v_order.payment_status <> 'pending' then
      raise exception 'Order cannot accept a payment from its current state';
    end if;

    update public.payment_transactions
    set status = 'success',
        provider_transaction_id = p_provider_transaction_id,
        provider_status = p_provider_status,
        gateway_response = p_gateway_response,
        paid_at = p_paid_at,
        verified_at = statement_timestamp(),
        failure_code = null
    where id = v_payment.id;

    update public.orders
    set status = 'placed', payment_status = 'paid'
    where id = v_order.id;

    insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
    values (
      null,
      'payment.paystack_verified',
      'order',
      v_order.id::text,
      jsonb_build_object('status', v_order.status, 'payment_status', v_order.payment_status),
      jsonb_build_object('status', 'placed', 'payment_status', 'paid', 'reference', p_reference)
    );
    return 'paid';
  end if;

  update public.payment_transactions
  set status = case
        when p_provider_status = 'abandoned' then 'abandoned'
        when p_provider_status = 'failed' then 'failed'
        else 'pending'
      end,
      provider_transaction_id = p_provider_transaction_id,
      provider_status = p_provider_status,
      gateway_response = p_gateway_response,
      verified_at = statement_timestamp(),
      failure_code = case when p_provider_status = 'failed' then 'provider_failed' else failure_code end
  where id = v_payment.id;
  return 'not_paid';
end;
$$;
revoke all on function public.reconcile_paystack_payment(text, text, text, bigint, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.reconcile_paystack_payment(text, text, text, bigint, text, timestamptz, text) to service_role;

revoke all on table public.payment_transactions, public.payment_webhook_events from public, anon, authenticated;
revoke all on sequence public.payment_webhook_events_id_seq from public, anon, authenticated;

alter table public.payment_transactions enable row level security;
alter table public.payment_webhook_events enable row level security;

create policy payment_transactions_customer_read on public.payment_transactions
for select to authenticated using (
  customer_id = (select auth.uid())
  and (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
);
create policy payment_transactions_admin_read on public.payment_transactions
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('admin'::public.univery_role))
);
create policy payment_webhook_events_admin_read on public.payment_webhook_events
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('admin'::public.univery_role))
);

grant select (
  id, order_id, reference, amount_kobo, currency, status, provider_status,
  gateway_response, failure_code, verified_at, paid_at, created_at, updated_at
) on public.payment_transactions to authenticated;
grant select (
  id, provider, event_key, event_type, attempts, received_at, processed_at, result, last_error
) on public.payment_webhook_events to authenticated;
grant all on public.payment_transactions, public.payment_webhook_events to service_role;
grant usage, select on sequence public.payment_webhook_events_id_seq to service_role;

comment on table public.payment_transactions is 'Paystack payment attempts are created by guarded customer RPCs and reconciled only by the service-role Edge Function.';
comment on table public.payment_webhook_events is 'Normalized, idempotent Paystack webhook receipt records. Raw provider payloads are intentionally not retained.';
