create or replace function private.set_order_total_kobo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.subtotal_kobo is null
     or new.delivery_fee_kobo is null
     or new.service_fee_kobo is null then
    raise exception 'Order subtotal and fees are required';
  end if;

  new.total_kobo := new.subtotal_kobo + new.delivery_fee_kobo + new.service_fee_kobo;

  if new.total_kobo < 0 then
    raise exception 'Order total cannot be negative';
  end if;

  return new;
end;
$$;

revoke all on function private.set_order_total_kobo() from public, anon, authenticated;

drop trigger if exists orders_set_total_kobo on public.orders;
create trigger orders_set_total_kobo
before insert or update of subtotal_kobo, delivery_fee_kobo, service_fee_kobo
on public.orders
for each row
execute function private.set_order_total_kobo();

update public.orders
set total_kobo = subtotal_kobo + delivery_fee_kobo + service_fee_kobo
where total_kobo is distinct from (subtotal_kobo + delivery_fee_kobo + service_fee_kobo);

alter table public.orders
  alter column total_kobo set not null;

alter table public.orders
  add constraint orders_total_kobo_check check (total_kobo >= 0);
