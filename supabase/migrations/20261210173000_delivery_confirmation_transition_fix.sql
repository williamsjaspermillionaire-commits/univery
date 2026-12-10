-- Align guarded order states with the existing two-step delivery PIN workflow.
-- The rider verifies the customer PIN; the customer then confirms receipt.

alter table public.orders
  drop constraint if exists orders_status_check;
alter table public.orders
  add constraint orders_status_check check (status = any (array[
    'awaiting_payment','placed','merchant_accepted','preparing','ready_for_pickup',
    'rider_assigned','picked_up','in_transit','arriving',
    'delivery_pending_confirmation','delivered','completed','cancelled'
  ]));

alter table public.order_events
  drop constraint if exists order_events_from_status_check;
alter table public.order_events
  add constraint order_events_from_status_check check (
    from_status is null or from_status = any (array[
      'awaiting_payment','placed','merchant_accepted','preparing','ready_for_pickup',
      'rider_assigned','picked_up','in_transit','arriving',
      'delivery_pending_confirmation','delivered','completed','cancelled'
    ])
  );
alter table public.order_events
  drop constraint if exists order_events_to_status_check;
alter table public.order_events
  add constraint order_events_to_status_check check (
    to_status = any (array[
      'awaiting_payment','placed','merchant_accepted','preparing','ready_for_pickup',
      'rider_assigned','picked_up','in_transit','arriving',
      'delivery_pending_confirmation','delivered','completed','cancelled'
    ])
  );

create or replace function private.guard_order_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.payment_status is distinct from old.payment_status then
    if not (
      (old.payment_status = 'pending' and new.payment_status = 'paid' and new.status = 'placed')
      or (old.payment_status = 'pending' and new.payment_status = 'failed' and new.status in ('awaiting_payment', 'cancelled'))
      or (old.payment_status = 'paid' and new.payment_status = 'refunded' and new.status = 'cancelled')
    ) then
      raise exception 'That payment status transition is not allowed';
    end if;
  end if;

  if new.status is distinct from old.status and not (
    (old.status = 'awaiting_payment' and new.status = 'placed' and new.payment_status = 'paid')
    or (old.status = 'awaiting_payment' and new.status = 'cancelled' and new.payment_status in ('pending', 'failed'))
    or (old.status = 'placed' and new.status = 'merchant_accepted' and new.payment_status = 'paid')
    or (old.status = 'placed' and new.status = 'cancelled' and new.payment_status = 'refunded')
    or (old.status = 'merchant_accepted' and new.status = 'preparing' and new.payment_status = 'paid')
    or (old.status = 'merchant_accepted' and new.status = 'cancelled' and new.payment_status = 'refunded')
    or (old.status = 'preparing' and new.status = 'ready_for_pickup' and new.payment_status = 'paid')
    or (old.status = 'preparing' and new.status = 'cancelled' and new.payment_status = 'refunded')
    or (old.status = 'ready_for_pickup' and new.status = 'rider_assigned' and new.payment_status = 'paid')
    or (old.status = 'rider_assigned' and new.status = 'picked_up' and new.payment_status = 'paid')
    or (old.status = 'picked_up' and new.status = 'in_transit' and new.payment_status = 'paid')
    or (old.status in ('picked_up', 'in_transit', 'arriving') and new.status = 'delivery_pending_confirmation' and new.payment_status = 'paid')
    or (old.status = 'delivery_pending_confirmation' and new.status = 'delivered' and new.payment_status = 'paid')
    or (old.status = 'in_transit' and new.status = 'delivered' and new.payment_status = 'paid')
    or (old.status = 'delivered' and new.status = 'completed' and new.payment_status = 'paid')
  ) then
    raise exception 'That order status transition is not allowed';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_order_transition() from public, anon, authenticated;
