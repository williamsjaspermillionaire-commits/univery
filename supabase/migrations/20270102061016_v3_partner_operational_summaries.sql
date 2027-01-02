-- Exact partner summaries independent of UI history limits.
-- No new table access, no writes, no RLS bypass: these functions run as the caller.
create or replace function public.get_my_merchant_operational_summary(
  p_business_id uuid,
  p_start_at timestamptz default null,
  p_end_at timestamptz default null
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_end timestamptz := least(coalesce(p_end_at, current_timestamp), current_timestamp);
  v_today timestamptz := pg_catalog.date_trunc('day', current_timestamp at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
  v_summary jsonb;
  v_catalog jsonb;
  v_top jsonb;
  v_stock jsonb;
begin
  if v_uid is null or (select private.is_current_user_active()) is not true
      or (select private.has_approved_role('merchant'::public.univery_role)) is not true then
    raise exception 'Approved merchant access required' using errcode = '42501';
  end if;
  if p_business_id is null or not exists (
    select 1 from public.merchant_businesses b where b.id = p_business_id and b.owner_id = v_uid
  ) then
    raise exception 'Store unavailable for this account' using errcode = '42501';
  end if;
  if p_start_at is not null and (not pg_catalog.isfinite(p_start_at) or p_start_at >= v_end)
      or p_end_at is not null and not pg_catalog.isfinite(p_end_at) then
    raise exception 'Choose a valid reporting period' using errcode = '22023';
  end if;

  select pg_catalog.jsonb_build_object(
    'paid_orders_today', count(*) filter (where o.payment_status = 'paid' and o.created_at >= v_today),
    'in_progress_orders', count(*) filter (where o.payment_status = 'paid' and o.status not in ('delivered','completed','cancelled','rejected')),
    'awaiting_acceptance', count(*) filter (where o.payment_status = 'paid' and o.status = 'placed'),
    'paid_completed_orders', count(*) filter (where o.payment_status = 'paid' and o.status in ('delivered','completed')),
    'gross_sales_kobo', coalesce(sum(o.subtotal_kobo) filter (where o.payment_status = 'paid' and o.status in ('delivered','completed')),0)::text,
    'commission_kobo', coalesce(sum(o.merchant_commission_kobo) filter (where o.payment_status = 'paid' and o.status in ('delivered','completed')),0)::text,
    'net_sales_kobo', coalesce(sum(o.merchant_net_kobo) filter (where o.payment_status = 'paid' and o.status in ('delivered','completed')),0)::text
  ) into v_summary
  from public.orders o
  where o.business_id = p_business_id and o.created_at <= v_end
    and (p_start_at is null or o.created_at >= p_start_at);

  select pg_catalog.jsonb_build_object(
    'total_products', count(*),
    'published_products', count(*) filter (where p.is_available),
    'available_units', coalesce(sum(greatest(coalesce(i.on_hand,0)-coalesce(i.reserved,0),0)),0),
    'low_stock_count', count(*) filter (where greatest(coalesce(i.on_hand,0)-coalesce(i.reserved,0),0) <= 5)
  ) into v_catalog
  from public.products p left join public.product_inventory i on i.product_id = p.id and i.business_id = p_business_id
  where p.business_id = p_business_id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) into v_top from (
    select oi.product_id, max(oi.product_name) as product_name, sum(oi.quantity) as quantity,
      sum(oi.line_total_kobo)::text as revenue_kobo
    from public.order_items oi join public.orders o on o.id = oi.order_id
    where o.business_id = p_business_id and oi.business_id = p_business_id
      and o.payment_status = 'paid' and o.status in ('delivered','completed')
      and o.created_at <= v_end and (p_start_at is null or o.created_at >= p_start_at)
    group by oi.product_id order by sum(oi.quantity) desc, oi.product_id nulls last limit 5
  ) t;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) into v_stock from (
    select p.id as product_id, p.name as product_name, coalesce(i.on_hand,0) as on_hand,
      coalesce(i.reserved,0) as reserved, greatest(coalesce(i.on_hand,0)-coalesce(i.reserved,0),0) as available_units,
      (i.product_id is null) as missing
    from public.products p left join public.product_inventory i on i.product_id = p.id and i.business_id = p_business_id
    where p.business_id = p_business_id and greatest(coalesce(i.on_hand,0)-coalesce(i.reserved,0),0) <= 5
    order by greatest(coalesce(i.on_hand,0)-coalesce(i.reserved,0),0), p.name, p.id limit 10
  ) t;

  return v_summary || v_catalog || pg_catalog.jsonb_build_object(
    'business_id', p_business_id, 'period_start', p_start_at, 'period_end', v_end,
    'reporting_timezone','Africa/Lagos','generated_at',current_timestamp,
    'top_products',v_top,'low_stock',v_stock
  );
end;
$$;
revoke all on function public.get_my_merchant_operational_summary(uuid,timestamptz,timestamptz) from public, anon;
grant execute on function public.get_my_merchant_operational_summary(uuid,timestamptz,timestamptz) to authenticated;

create or replace function public.get_my_rider_operational_summary(
  p_start_at timestamptz default null,
  p_end_at timestamptz default null
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_end timestamptz := least(coalesce(p_end_at,current_timestamp),current_timestamp);
  v_today timestamptz := pg_catalog.date_trunc('day',current_timestamp at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
  v_summary jsonb;
begin
  if v_uid is null or (select private.is_current_user_active()) is not true
      or (select private.has_approved_role('rider'::public.univery_role)) is not true then
    raise exception 'Approved rider access required' using errcode = '42501';
  end if;
  if p_start_at is not null and (not pg_catalog.isfinite(p_start_at) or p_start_at >= v_end)
      or p_end_at is not null and not pg_catalog.isfinite(p_end_at) then
    raise exception 'Choose a valid reporting period' using errcode = '22023';
  end if;
  select pg_catalog.jsonb_build_object(
    'paid_orders_today',count(*) filter (where o.payment_status = 'paid' and o.created_at >= v_today),
    'in_progress_orders',count(*) filter (where o.payment_status = 'paid' and o.status not in ('delivered','completed','cancelled','rejected')),
    'paid_completed_orders',count(*) filter (where o.payment_status = 'paid' and o.status in ('delivered','completed')),
    'gross_delivery_fees_kobo',coalesce(sum(o.delivery_fee_kobo) filter (where o.payment_status = 'paid' and o.status in ('delivered','completed')),0)::text
  ) into v_summary from public.orders o
  where o.assigned_rider_id = v_uid and o.created_at <= v_end
    and (p_start_at is null or o.created_at >= p_start_at);
  return v_summary || pg_catalog.jsonb_build_object(
    'period_start',p_start_at,'period_end',v_end,'reporting_timezone','Africa/Lagos','generated_at',current_timestamp
  );
end;
$$;
revoke all on function public.get_my_rider_operational_summary(timestamptz,timestamptz) from public, anon;
grant execute on function public.get_my_rider_operational_summary(timestamptz,timestamptz) to authenticated;

comment on function public.get_my_merchant_operational_summary(uuid,timestamptz,timestamptz) is
  'Caller-scoped all-history merchandise totals. Kobo sums are decimal strings; not bank balances or proof of payout. Today uses Africa/Lagos. Catalogue stock is current, outside the sales period.';
comment on function public.get_my_rider_operational_summary(timestamptz,timestamptz) is
  'Caller-scoped all-history delivery fees on paid fulfilled orders. Not verified rider earnings or payouts. Today uses Africa/Lagos.';
