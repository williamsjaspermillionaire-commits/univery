create or replace function public.finalize_paystack_payment(p_reference text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.payment_transactions%rowtype;
  v_order public.orders%rowtype;
  v_now timestamptz := pg_catalog.statement_timestamp();
begin
  if coalesce((current_setting('request.jwt.claims', true)::jsonb ->> 'role'), '') <> 'service_role' then
    raise exception 'Server payment verification required' using errcode = '42501';
  end if;

  select * into v_tx from public.payment_transactions where reference = p_reference for update;
  if not found then raise exception 'Payment reference not found'; end if;
  select * into v_order from public.orders where id = v_tx.order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.customer_id is distinct from v_tx.customer_id then raise exception 'Payment customer does not match order'; end if;
  if v_order.total_kobo is distinct from v_tx.amount_kobo then raise exception 'Payment amount does not match order'; end if;

  -- Idempotency for normal paid orders and late success on a cancelled order.
  if v_tx.status = 'success' and v_order.payment_status = 'paid'
    and v_order.status in ('placed','cancelled') then
    return v_order.id;
  end if;
  if v_tx.status not in ('initializing','initialized') then raise exception 'Payment transaction is not active'; end if;

  -- A cancellation can race the customer completing Paystack. Record the charge
  -- and automatically create a refund review request rather than leaving a
  -- verified charge stuck as an active payment attempt.
  if v_order.status = 'cancelled' and v_order.payment_status = 'pending' then
    update public.orders set payment_status = 'paid', updated_at = v_now where id = v_order.id;
    update public.payment_transactions set status = 'success', paid_at = v_now, updated_at = v_now, failure_message = null where id = v_tx.id;
    insert into public.order_events(order_id,actor_id,from_status,to_status,from_payment_status,to_payment_status,created_at)
    values(v_order.id,null,'cancelled','cancelled','pending','paid',v_now);
    if not exists(select 1 from public.refund_requests r where r.order_id=v_order.id and r.status in ('requested','under_review','approved','processing')) then
      insert into public.refund_requests(order_id,requester_id,amount_kobo,reason,status,created_at,updated_at)
      values(v_order.id,v_order.customer_id,v_order.total_kobo,'Verified Paystack payment completed after order cancellation. Refund review required.','requested',v_now,v_now);
    end if;
    return v_order.id;
  end if;

  if v_order.payment_status <> 'pending' or v_order.status <> 'awaiting_payment' then
    raise exception 'Order is no longer awaiting payment';
  end if;
  update public.orders set payment_status = 'paid', status = 'placed', updated_at = v_now where id = v_order.id;
  update public.payment_transactions set status = 'success', paid_at = v_now, updated_at = v_now, failure_message = null where id = v_tx.id;
  return v_order.id;
end;
$$;
revoke all on function public.finalize_paystack_payment(text) from public, anon, authenticated;
grant execute on function public.finalize_paystack_payment(text) to service_role;