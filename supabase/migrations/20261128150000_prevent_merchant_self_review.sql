-- A privileged administrator must not approve, reject, or suspend their own business.
-- Preserve the original review workflow while enforcing this separation of duties.

create or replace function public.review_merchant_business(
  p_business_id uuid,
  p_decision text,
  p_reviewer_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_owner_id uuid;
begin
  if not private.is_current_user_active()
    or not private.has_approved_role('admin'::public.univery_role) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected', 'suspended') then
    raise exception 'Invalid business decision';
  end if;
  if p_reviewer_note is not null and length(p_reviewer_note) > 1200 then
    raise exception 'Reviewer note is too long';
  end if;

  select b.status, b.owner_id into v_status, v_owner_id
  from public.merchant_businesses as b
  where b.id = p_business_id
  for update;
  if not found then
    raise exception 'Business not found';
  end if;
  if v_owner_id = (select auth.uid()) then
    raise exception 'Administrators cannot review their own businesses' using errcode = '42501';
  end if;
  if not (
    (v_status = 'pending_review' and p_decision in ('approved', 'rejected'))
    or (v_status = 'approved' and p_decision = 'suspended')
    or (v_status = 'suspended' and p_decision = 'approved')
  ) then
    raise exception 'That business review transition is not allowed';
  end if;

  update public.merchant_businesses
  set status = p_decision,
      is_open = case when p_decision in ('rejected', 'suspended') then false else is_open end
  where id = p_business_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    (select auth.uid()),
    'merchant_business.' || p_decision,
    'merchant_business',
    p_business_id::text,
    jsonb_build_object('status', v_status),
    jsonb_build_object('status', p_decision, 'reviewer_note', p_reviewer_note)
  );
end;
$$;

revoke all on function public.review_merchant_business(uuid, text, text) from public, anon;
grant execute on function public.review_merchant_business(uuid, text, text) to authenticated;
