create table public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 500),
  kind text not null default 'general',
  entity_type text,
  entity_id uuid,
  created_at timestamptz not null default pg_catalog.statement_timestamp(),
  read_at timestamptz
);

create index user_notifications_user_created_idx
  on public.user_notifications(user_id, created_at desc);
create index user_notifications_unread_idx
  on public.user_notifications(user_id, created_at desc)
  where read_at is null;

alter table public.user_notifications enable row level security;
revoke all on public.user_notifications from public, anon, authenticated;
grant select on public.user_notifications to authenticated;
grant update (read_at) on public.user_notifications to authenticated;

create policy "users can read their own notifications"
on public.user_notifications
for select
to authenticated
using (user_id = (select auth.uid()) and (select private.is_current_user_active()));

create policy "users can mark their own notifications read"
on public.user_notifications
for update
to authenticated
using (user_id = (select auth.uid()) and (select private.is_current_user_active()))
with check (user_id = (select auth.uid()) and (select private.is_current_user_active()));

create or replace function private.notify_order_participants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_merchant_owner uuid;
  v_status_label text;
begin
  select owner_id into v_merchant_owner
  from public.merchant_businesses
  where id = new.business_id;

  v_status_label := pg_catalog.replace(coalesce(new.status, 'updated'), '_', ' ');

  if old.status is distinct from new.status then
    insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)
    values (new.customer_id,'Order update','Your order is now ' || v_status_label || '.','order_status','order',new.id);

    if v_merchant_owner is not null then
      insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)
      values (v_merchant_owner,'Order status changed','An order is now ' || v_status_label || '.','order_status','order',new.id);
    end if;

    if new.assigned_rider_id is not null then
      insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)
      values (new.assigned_rider_id,'Delivery update','Your assigned delivery is now ' || v_status_label || '.','delivery_status','order',new.id);
    end if;
  end if;

  if old.assigned_rider_id is distinct from new.assigned_rider_id and new.assigned_rider_id is not null then
    insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)
    values
      (new.customer_id,'Rider assigned','A rider has been assigned to your order.','rider_assigned','order',new.id),
      (new.assigned_rider_id,'New delivery assigned','A campus delivery has been assigned to you.','delivery_assigned','order',new.id);
  end if;

  if old.payment_status is distinct from new.payment_status and new.payment_status = 'paid' then
    if v_merchant_owner is not null then
      insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)
      values (v_merchant_owner,'New paid order','A customer payment is confirmed. You can begin fulfilling the order.','payment_confirmed','order',new.id);
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.notify_order_participants() from public, anon, authenticated;

create trigger orders_notify_participants
after update of status, payment_status, assigned_rider_id
on public.orders
for each row
when (
  old.status is distinct from new.status
  or old.payment_status is distinct from new.payment_status
  or old.assigned_rider_id is distinct from new.assigned_rider_id
)
execute function private.notify_order_participants();

alter publication supabase_realtime add table public.user_notifications;
