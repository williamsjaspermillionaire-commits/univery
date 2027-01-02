-- Read-only finance queue and server-only verification audit. Never initiates a charge.
create table private.payment_reconciliation_checks (
 id uuid primary key default gen_random_uuid(),
 payment_id uuid not null references public.payment_transactions(id) on delete restrict,
 actor_id uuid not null references auth.users(id) on delete restrict,
 outcome text not null default 'pending' check(outcome in ('pending','provider_pending','provider_failed','mismatch','confirmed','manual_review','unavailable')),
 created_at timestamptz not null default now(),
 completed_at timestamptz
);
alter table private.payment_reconciliation_checks enable row level security;
revoke all on private.payment_reconciliation_checks from public,anon,authenticated;
create index payment_reconciliation_checks_recent_idx on private.payment_reconciliation_checks(payment_id,created_at desc,id desc);

create function public.begin_payment_reconciliation(p_reference text,p_actor_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_payment uuid;v_check uuid;
begin
 select id into v_payment from public.payment_transactions where reference=p_reference for update;
 if v_payment is null then raise exception 'Payment not found';end if;
 if exists(select 1 from private.payment_reconciliation_checks where payment_id=v_payment and created_at>now()-interval '30 seconds') then
  return null;
 end if;
 insert into private.payment_reconciliation_checks(payment_id,actor_id) values(v_payment,p_actor_id) returning id into v_check;
 return v_check;
end $$;
create function public.finish_payment_reconciliation(p_check_id uuid,p_outcome text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_outcome not in ('provider_pending','provider_failed','mismatch','confirmed','manual_review','unavailable') or p_outcome is null then raise exception 'Invalid outcome';end if;
 update private.payment_reconciliation_checks set outcome=p_outcome,completed_at=now() where id=p_check_id and outcome='pending';
end $$;
revoke all on function public.begin_payment_reconciliation(text,uuid),public.finish_payment_reconciliation(uuid,text) from public,anon,authenticated;
grant execute on function public.begin_payment_reconciliation(text,uuid),public.finish_payment_reconciliation(uuid,text) to service_role;

create function public.admin_payment_reconciliation(p_page integer default 1,p_filter text default 'attention',p_search text default '')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_result jsonb;
begin
 if private.is_current_user_active() is not true or private.has_admin_permission('finance') is not true then raise exception 'Finance permission required' using errcode='42501';end if;
 if p_page is null or p_page<1 or p_page>10000 or p_filter is null or p_filter not in('attention','pending','failed','success','all') or p_search is null or length(p_search)>100 then raise exception 'Invalid payment filters' using errcode='22023';end if;
 with candidates as (
  select pt.id payment_id,pt.order_id,pt.customer_id,pt.reference,pt.amount_kobo::text amount_kobo,pt.currency,pt.provider,pt.status,pt.created_at,pt.paid_at,
   o.status order_status,o.payment_status,
   c.outcome last_check_outcome,c.created_at last_checked_at,
   case when pt.amount_kobo<>o.total_kobo or pt.customer_id<>o.customer_id then 'order_mismatch'
    when c.outcome in('mismatch','manual_review') then c.outcome
    when pt.status='success' and o.payment_status not in('paid','refunded') then 'paid_order_unconfirmed'
    when pt.status='success' and o.status='cancelled' and o.payment_status='paid' then 'refund_review'
    when pt.status='failed' then 'failed'
    when pt.status in('initializing','initialized') and pt.created_at<now()-interval '15 minutes' then 'stale_pending'
    when c.outcome='pending' and c.created_at<now()-interval '2 minutes' then 'check_interrupted'
    when c.outcome='unavailable' then 'verification_unavailable'
    else 'none' end attention
  from public.payment_transactions pt join public.orders o on o.id=pt.order_id
  left join lateral (select outcome,created_at from private.payment_reconciliation_checks pc where pc.payment_id=pt.id order by pc.created_at desc,pc.id desc limit 1)c on true
  where (p_search='' or position(lower(p_search) in lower(pt.reference))>0 or position(lower(p_search) in pt.order_id::text)>0)
 ), selected as (
  select * from candidates where p_filter='all' or p_filter='attention' and attention<>'none' or p_filter='pending' and status in('initializing','initialized') or p_filter='failed' and status='failed' or p_filter='success' and status='success'
  order by created_at desc,payment_id desc limit 26 offset (p_page-1)*25
 ) select jsonb_build_object('page',p_page,'page_size',25,'has_more',count(*)>25,'items',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.payment_id desc) from (select * from selected order by created_at desc,payment_id desc limit 25)x),'[]'::jsonb)) into v_result from selected;
 return v_result;
end $$;

-- One reference for a separately authenticated server-side finance verification.
-- No authorization URL, access code or arbitrary customer lookup is exposed.
create function public.admin_payment_reconciliation_reference(p_reference text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_result jsonb;
begin
 if private.is_current_user_active() is not true or private.has_admin_permission('finance') is not true then raise exception 'Finance permission required' using errcode='42501';end if;
 select jsonb_build_object('id',id,'order_id',order_id,'customer_id',customer_id,'reference',reference,'amount_kobo',amount_kobo::text,'currency',currency,'status',status) into v_result from public.payment_transactions where reference=p_reference;
 return v_result;
end $$;
revoke all on function public.admin_payment_reconciliation(integer,text,text),public.admin_payment_reconciliation_reference(text) from public,anon;
grant execute on function public.admin_payment_reconciliation(integer,text,text),public.admin_payment_reconciliation_reference(text) to authenticated;
