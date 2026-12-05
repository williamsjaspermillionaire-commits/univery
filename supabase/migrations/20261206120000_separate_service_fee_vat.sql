-- UNIVERY: keep the service fee and VAT as separate checkout line items.
-- Service fee: ₦50 below ₦10,000 goods subtotal; ₦100 at/above ₦10,000.
-- VAT is calculated separately at the currently configured 7.5% planning rate.
-- Confirm the applicable VAT treatment with a Nigerian tax professional before launch.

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
    new.service_fee_kobo::numeric * 75 / 1000
  )::bigint;
  return new;
end;
$$;

alter table public.orders
  alter column total_kobo set expression as (
    subtotal_kobo + delivery_fee_kobo + service_fee_kobo + service_fee_vat_kobo
  );

comment on column public.orders.service_fee_kobo is
  'UNIVERY service fee in kobo, separate from VAT: ₦50 below ₦10,000 goods subtotal; ₦100 at or above ₦10,000.';
comment on column public.orders.service_fee_vat_kobo is
  'Separate VAT amount in kobo, currently calculated at 7.5% of the UNIVERY service fee; not platform revenue.';
comment on column public.orders.total_kobo is
  'Generated customer payable total: goods subtotal + delivery fee + service fee + separately stated VAT.';
