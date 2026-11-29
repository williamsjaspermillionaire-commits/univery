drop policy admin_payouts_access on public.admin_payouts;
create policy admin_payouts_finance_read
on public.admin_payouts
for select
to authenticated
using (private.has_admin_permission('finance'));

create or replace function public.admin_create_payout(
  p_payee_id uuid,
  p_payee_role text,
  p_amount_kobo bigint,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_payout_id uuid;
begin
  if not private.has_admin_permission('finance') then
    raise exception 'Finance permission required' using errcode = '42501';
  end if;
  if p_payee_id is null or p_payee_role not in ('rider','merchant','influencer') then
    raise exception 'Valid payee and role are required';
  end if;
  if p_amount_kobo is null or p_amount_kobo <= 0 then
    raise exception 'Payout amount must be greater than zero';
  end if;
  if p_notes is not null and pg_catalog.length(p_notes) > 500 then
    raise exception 'Payout notes are too long';
  end if;
  if not exists (
    select 1 from public.user_roles ur
    where ur.user_id = p_payee_id
      and ur.role::text = p_payee_role
      and ur.status = 'approved'
  ) then
    raise exception 'Payee does not have the selected approved role';
  end if;

  insert into public.admin_payouts(payee_id,payee_role,amount_kobo,status,notes,created_by)
  values(p_payee_id,p_payee_role,p_amount_kobo,'pending',p_notes,(select auth.uid()))
  returning id into v_payout_id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,after_state)
  values((select auth.uid()),'payout.created','admin_payouts',v_payout_id::text,
    jsonb_build_object('payee_id',p_payee_id,'payee_role',p_payee_role,'amount_kobo',p_amount_kobo,'status','pending'));
  return v_payout_id;
end;
$function$;

create or replace function public.admin_update_payout_status(
  p_payout_id uuid,
  p_next_status text,
  p_payment_reference text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_payout public.admin_payouts%rowtype;
begin
  if not private.has_admin_permission('finance') then
    raise exception 'Finance permission required' using errcode = '42501';
  end if;
  select * into v_payout from public.admin_payouts
  where id = p_payout_id
  for update;
  if not found then
    raise exception 'Payout record not found';
  end if;
  if not (
    (v_payout.status = 'pending' and p_next_status in ('approved','rejected'))
    or (v_payout.status = 'approved' and p_next_status in ('paid','rejected'))
  ) then
    raise exception 'Invalid payout status transition';
  end if;
  if p_next_status = 'paid' and (p_payment_reference is null or pg_catalog.length(pg_catalog.btrim(p_payment_reference)) = 0 or pg_catalog.length(p_payment_reference) > 160) then
    raise exception 'A verified transfer reference is required to mark paid';
  end if;

  update public.admin_payouts
  set status = p_next_status,
      payment_reference = case when p_next_status = 'paid' then pg_catalog.btrim(p_payment_reference) else payment_reference end,
      reviewed_by = (select auth.uid()),
      updated_at = pg_catalog.statement_timestamp()
  where id = p_payout_id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'payout.status_changed','admin_payouts',p_payout_id::text,
    jsonb_build_object('status',v_payout.status,'payment_reference',v_payout.payment_reference),
    jsonb_build_object('status',p_next_status,'payment_reference',case when p_next_status='paid' then pg_catalog.btrim(p_payment_reference) else v_payout.payment_reference end));
end;
$function$;

revoke all on function public.admin_create_payout(uuid,text,bigint,text) from public, anon;
grant execute on function public.admin_create_payout(uuid,text,bigint,text) to authenticated;
revoke all on function public.admin_update_payout_status(uuid,text,text) from public, anon;
grant execute on function public.admin_update_payout_status(uuid,text,text) to authenticated;
