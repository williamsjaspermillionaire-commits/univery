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
    if new.customer_id is not null then
      insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)
      values (new.customer_id,'Order update','Your order is now ' || v_status_label || '.','order_status','order',new.id);
    end if;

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
    if new.customer_id is not null then
      insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)
      values (new.customer_id,'Rider assigned','A rider has been assigned to your order.','rider_assigned','order',new.id);
    end if;
    insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)
    values (new.assigned_rider_id,'New delivery assigned','A campus delivery has been assigned to you.','delivery_assigned','order',new.id);
  end if;

  if old.payment_status is distinct from new.payment_status and new.payment_status = 'paid'
     and v_merchant_owner is not null then
    insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)
    values (v_merchant_owner,'New paid order','A customer payment is confirmed. You can begin fulfilling the order.','payment_confirmed','order',new.id);
  end if;

  return new;
end;
$$;

revoke all on function private.notify_order_participants() from public, anon, authenticated;
