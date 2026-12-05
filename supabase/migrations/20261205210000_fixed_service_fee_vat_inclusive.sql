-- UNIVERY: fixed service fee tiers with VAT included in the displayed amount.
-- Orders below ₦10,000 pay ₦50; orders of ₦10,000 and above pay ₦100.
-- VAT is calculated as a component of the VAT-inclusive service fee at 7.5%.

alter table public.orders
  add column service_fee_vat_kobo bigint not null default 0
  check (service_fee_vat_kobo >= 0 and service_fee_vat_kobo <= service_fee_kobo);

create or replace function private.set_order_service_fee()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.service_fee_kobo := case
    when new.subtotal_kobo < 1000000 then 5000
    else 10000
  end;
  new.service_fee_vat_kobo := pg_catalog.round(
    new.service_fee_kobo::numeric * 750 / 10750
  )::bigint;
  return new;
end;
$$;

revoke all on function private.set_order_service_fee() from public, anon, authenticated;

create trigger orders_set_service_fee
before insert on public.orders
for each row execute function private.set_order_service_fee();

comment on column public.orders.service_fee_kobo is
  'Customer-facing service fee in kobo, VAT-inclusive: ₦50 below ₦10,000 goods subtotal; ₦100 at or above ₦10,000.';
comment on column public.orders.service_fee_vat_kobo is
  'VAT component in kobo included within service_fee_kobo, calculated at 7.5%; not platform revenue.';
