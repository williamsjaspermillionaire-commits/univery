create or replace function public.review_merchant_business(
  p_business_id uuid,
  p_decision text,
  p_reviewer_note text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_status text;
  v_owner_id uuid;
begin
  if not private.has_admin_permission('merchants') then
    raise exception 'Merchant review permission required' using errcode = '42501';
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
$function$;

create or replace function public.review_role_application(
  p_application_id uuid,
  p_decision public.role_application_status,
  p_reviewer_note text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_application public.role_applications%rowtype;
begin
  if not (
    private.has_admin_permission('applications')
    or private.has_admin_permission('influencers')
  ) then
    raise exception 'Role application review permission required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Role applications can only be approved or rejected';
  end if;
  if p_reviewer_note is not null and pg_catalog.length(p_reviewer_note) > 1200 then
    raise exception 'Reviewer note is too long';
  end if;

  select * into v_application
  from public.role_applications
  where id = p_application_id
  for update;
  if not found or v_application.status <> 'pending' then
    raise exception 'Pending role application not found';
  end if;

  if v_application.role = 'influencer' then
    if not private.has_admin_permission('influencers') then
      raise exception 'Influencer review permission required' using errcode = '42501';
    end if;
  elsif not private.has_admin_permission('applications') then
    raise exception 'Role application review permission required' using errcode = '42501';
  end if;

  if v_application.user_id = (select auth.uid()) then
    raise exception 'Administrators cannot review their own role applications' using errcode = '42501';
  end if;

  update public.role_applications
  set status = p_decision,
      reviewer_note = p_reviewer_note,
      reviewed_by = (select auth.uid()),
      reviewed_at = pg_catalog.statement_timestamp()
  where id = p_application_id;

  if p_decision = 'approved' then
    insert into public.user_roles (user_id, role, status, approved_by, approved_at)
    values (v_application.user_id, v_application.role, 'approved', (select auth.uid()), pg_catalog.statement_timestamp())
    on conflict (user_id, role) do update
      set status = 'approved', approved_by = excluded.approved_by, approved_at = excluded.approved_at;
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    (select auth.uid()),
    'role_application.' || p_decision::text,
    'role_application',
    p_application_id::text,
    pg_catalog.jsonb_build_object('status', v_application.status, 'role', v_application.role),
    pg_catalog.jsonb_build_object('status', p_decision, 'role', v_application.role, 'user_id', v_application.user_id)
  );
end;
$function$;
