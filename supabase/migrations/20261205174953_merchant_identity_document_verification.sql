insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values (
  'merchant-verification-documents',
  'merchant-verification-documents',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'application/pdf']
)
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

alter table public.role_applications
  add column if not exists identity_document_path text,
  add column if not exists identity_document_type text,
  add column if not exists identity_applicant_name text,
  add column if not exists identity_consent_at timestamptz,
  add column if not exists identity_consent_version text,
  add column if not exists identity_verified_at timestamptz,
  add column if not exists identity_verified_by uuid references auth.users(id) on delete set null,
  add column if not exists identity_document_delete_after timestamptz,
  add column if not exists identity_document_deleted_at timestamptz;

alter table public.role_applications
  add constraint role_applications_identity_document_type_check
  check (
    identity_document_type is null
    or identity_document_type in ('national_id_card', 'international_passport', 'voter_card')
  );

alter table public.role_applications
  add constraint role_applications_identity_verification_check
  check (
    (identity_verified_at is null and identity_verified_by is null)
    or (identity_verified_at is not null and identity_verified_by is not null)
  );

alter table public.role_applications
  add constraint role_applications_identity_consent_check
  check (
    (identity_consent_at is null and identity_consent_version is null)
    or (identity_consent_at is not null and identity_consent_version = 'merchant-id-v1')
  );

alter table public.role_applications
  add constraint role_applications_identity_document_cleanup_check
  check (
    identity_document_deleted_at is null
    or (identity_document_path is null and identity_document_delete_after is not null)
  );

create unique index role_applications_identity_document_path_idx
  on public.role_applications(identity_document_path)
  where identity_document_path is not null;

create index role_applications_identity_document_cleanup_idx
  on public.role_applications(identity_document_delete_after)
  where identity_document_path is not null and identity_document_delete_after is not null;

create or replace function private.is_valid_merchant_identity_document_path(p_owner_id uuid, p_path text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_owner_id is not null
    and p_path is not null
    and p_path ~ (
      '^' || p_owner_id::text ||
      '/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}' ||
      '/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](pdf|jpe?g|png)$'
    );
$$;

revoke all on function private.is_valid_merchant_identity_document_path(uuid, text) from public, anon;
grant execute on function private.is_valid_merchant_identity_document_path(uuid, text) to authenticated;

create or replace function private.capture_merchant_identity_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
  v_type text;
  v_applicant_name text;
begin
  if new.role <> 'merchant'::public.univery_role then
    return new;
  end if;

  v_path := new.application_details ->> 'identity_document_path';
  v_type := new.application_details ->> 'identity_document_type';

  if new.user_id is distinct from (select auth.uid()) then
    raise exception 'Merchant identity documents must be submitted by the applicant' using errcode = '42501';
  end if;
  if v_type is null or v_type not in ('national_id_card', 'international_passport', 'voter_card') then
    raise exception 'Choose a supported government-issued identity document';
  end if;
  if new.application_details ->> 'identity_document_consent' is distinct from 'yes' then
    raise exception 'Consent to private identity document processing is required';
  end if;
  select nullif(pg_catalog.btrim(p.full_name), '')
  into v_applicant_name
  from public.profiles p
  where p.id = new.user_id;
  if v_applicant_name is null then
    raise exception 'Complete your profile name before applying as a merchant';
  end if;
  if not private.is_valid_merchant_identity_document_path(new.user_id, v_path) then
    raise exception 'Upload one valid identity document before submitting';
  end if;
  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'merchant-verification-documents'
      and o.name = v_path
  ) then
    raise exception 'The uploaded identity document could not be found';
  end if;

  new.identity_document_path := v_path;
  new.identity_document_type := v_type;
  new.identity_applicant_name := v_applicant_name;
  new.identity_consent_at := pg_catalog.statement_timestamp();
  new.identity_consent_version := 'merchant-id-v1';
  new.application_details := new.application_details
    - 'identity_document_path'
    - 'identity_document_type'
    - 'identity_document_consent';
  return new;
end;
$$;

revoke all on function private.capture_merchant_identity_document() from public, anon, authenticated;

drop trigger if exists role_applications_capture_merchant_identity_document on public.role_applications;
create trigger role_applications_capture_merchant_identity_document
before insert on public.role_applications
for each row execute function private.capture_merchant_identity_document();

create or replace function private.guard_merchant_identity_document_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_operation text := current_setting('univery.identity_document_operation', true);
  v_decision boolean;
begin
  if old.role <> 'merchant'::public.univery_role then
    return new;
  end if;

  v_decision := old.status is distinct from new.status
    and new.status in ('approved'::public.role_application_status, 'rejected'::public.role_application_status);

  if new.status = 'approved'::public.role_application_status
    and old.status is distinct from new.status then
    if old.identity_document_path is null
      or old.identity_verified_at is null
      or old.identity_consent_at is null then
      raise exception 'A consented merchant identity document must be verified before approval';
    end if;
    if not exists (
      select 1
      from storage.objects o
      where o.bucket_id = 'merchant-verification-documents'
        and o.name = old.identity_document_path
    ) then
      raise exception 'The verified merchant identity document is no longer available';
    end if;
  end if;

  if v_decision and old.identity_document_path is not null then
    new.identity_document_delete_after :=
      coalesce(new.reviewed_at, pg_catalog.statement_timestamp()) + interval '30 days';
  end if;

  if (
    new.identity_document_path is distinct from old.identity_document_path
    or new.identity_document_type is distinct from old.identity_document_type
    or new.identity_applicant_name is distinct from old.identity_applicant_name
    or new.identity_consent_at is distinct from old.identity_consent_at
    or new.identity_consent_version is distinct from old.identity_consent_version
    or new.identity_verified_at is distinct from old.identity_verified_at
    or new.identity_verified_by is distinct from old.identity_verified_by
  ) and coalesce(v_operation, '') not in ('attach', 'verify', 'purge') then
    raise exception 'Merchant identity document changes require the secure verification workflow'
      using errcode = '42501';
  end if;

  if new.identity_document_delete_after is distinct from old.identity_document_delete_after
    and coalesce(v_operation, '') <> 'purge'
    and not v_decision then
    raise exception 'Merchant identity document retention is managed by the review workflow'
      using errcode = '42501';
  end if;

  if new.identity_document_deleted_at is distinct from old.identity_document_deleted_at
    and coalesce(v_operation, '') <> 'purge' then
    raise exception 'Merchant identity document cleanup is managed by the retention workflow'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function private.guard_merchant_identity_document_changes() from public, anon, authenticated;

drop trigger if exists role_applications_guard_merchant_identity_document on public.role_applications;
create trigger role_applications_guard_merchant_identity_document
before update on public.role_applications
for each row execute function private.guard_merchant_identity_document_changes();

create or replace function public.admin_verify_merchant_identity_document(
  p_application_id uuid,
  p_reviewer_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.role_applications%rowtype;
begin
  if not private.is_current_user_active()
    or not private.has_admin_permission('applications') then
    raise exception 'Application review permission required' using errcode = '42501';
  end if;
  if p_reviewer_note is not null and pg_catalog.length(p_reviewer_note) > 1200 then
    raise exception 'Reviewer note is too long';
  end if;

  select * into v_application
  from public.role_applications
  where id = p_application_id
  for update;

  if not found or v_application.role <> 'merchant'::public.univery_role
    or v_application.status <> 'pending'::public.role_application_status then
    raise exception 'Pending merchant application not found';
  end if;
  if v_application.user_id = (select auth.uid()) then
    raise exception 'Administrators cannot verify their own identity document' using errcode = '42501';
  end if;
  if v_application.identity_document_path is null
    or v_application.identity_verified_at is not null
    or v_application.identity_consent_at is null then
    raise exception 'This identity document is missing or has already been verified';
  end if;
  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'merchant-verification-documents'
      and o.name = v_application.identity_document_path
  ) then
    raise exception 'The merchant identity document is no longer available';
  end if;

  perform pg_catalog.set_config('univery.identity_document_operation', 'verify', true);
  update public.role_applications
  set identity_verified_at = pg_catalog.statement_timestamp(),
      identity_verified_by = (select auth.uid())
  where id = p_application_id;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    (select auth.uid()),
    'merchant.identity_document_verified',
    'role_application',
    p_application_id::text,
    pg_catalog.jsonb_build_object('identity_verified_at', null),
    pg_catalog.jsonb_build_object(
      'identity_verified_at', pg_catalog.statement_timestamp(),
      'identity_document_type', v_application.identity_document_type,
      'reviewer_note', nullif(pg_catalog.btrim(p_reviewer_note), '')
    )
  );
end;
$$;

revoke all on function public.admin_verify_merchant_identity_document(uuid, text) from public, anon;
grant execute on function public.admin_verify_merchant_identity_document(uuid, text) to authenticated;

create or replace function public.attach_merchant_identity_document(
  p_application_id uuid,
  p_identity_document_path text,
  p_identity_document_type text,
  p_identity_consent boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.role_applications%rowtype;
  v_applicant_name text;
begin
  if not private.is_current_user_active() then
    raise exception 'Active sign-in required' using errcode = '42501';
  end if;
  if p_identity_document_type is null
    or p_identity_document_type not in ('national_id_card', 'international_passport', 'voter_card')
    or not private.is_valid_merchant_identity_document_path((select auth.uid()), p_identity_document_path)
    or p_identity_consent is not true then
    raise exception 'Choose a supported ID and upload it securely before continuing';
  end if;

  select * into v_application
  from public.role_applications
  where id = p_application_id
    and user_id = (select auth.uid())
    and role = 'merchant'::public.univery_role
    and status = 'pending'::public.role_application_status
  for update;

  if not found or v_application.identity_verified_at is not null then
    raise exception 'A pending, unverified merchant application was not found';
  end if;
  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'merchant-verification-documents'
      and o.name = p_identity_document_path
  ) then
    raise exception 'The uploaded identity document could not be found';
  end if;
  select nullif(pg_catalog.btrim(p.full_name), '')
  into v_applicant_name
  from public.profiles p
  where p.id = (select auth.uid());
  if v_applicant_name is null then
    raise exception 'Complete your profile name before attaching an identity document';
  end if;

  perform pg_catalog.set_config('univery.identity_document_operation', 'attach', true);
  update public.role_applications
  set identity_document_path = p_identity_document_path,
      identity_document_type = p_identity_document_type,
      identity_applicant_name = coalesce(identity_applicant_name, v_applicant_name),
      identity_consent_at = coalesce(identity_consent_at, pg_catalog.statement_timestamp()),
      identity_consent_version = coalesce(identity_consent_version, 'merchant-id-v1')
  where id = p_application_id;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    (select auth.uid()),
    'merchant.identity_document_uploaded',
    'role_application',
    p_application_id::text,
    pg_catalog.jsonb_build_object('identity_document_type', v_application.identity_document_type),
    pg_catalog.jsonb_build_object('identity_document_type', p_identity_document_type)
  );
end;
$$;

revoke all on function public.attach_merchant_identity_document(uuid, text, text, boolean) from public, anon;
grant execute on function public.attach_merchant_identity_document(uuid, text, text, boolean) to authenticated;

create or replace function public.list_expired_merchant_identity_documents()
returns table(application_id uuid, object_path text, object_exists boolean)
language sql
security definer
set search_path = ''
as $$
  select a.id, a.identity_document_path, (o.name is not null)
  from public.role_applications a
  left join storage.objects o
    on o.bucket_id = 'merchant-verification-documents'
    and o.name = a.identity_document_path
  where a.identity_document_path is not null
    and a.identity_document_delete_after <= pg_catalog.statement_timestamp()
  union all
  select null::uuid, o.name, true
  from storage.objects o
  where o.bucket_id = 'merchant-verification-documents'
    and o.created_at <= pg_catalog.statement_timestamp() - interval '24 hours'
    and not exists (
      select 1
      from public.role_applications a
      where a.identity_document_path = o.name
    )
  limit 100;
$$;

revoke all on function public.list_expired_merchant_identity_documents() from public, anon, authenticated;
grant execute on function public.list_expired_merchant_identity_documents() to service_role;

create or replace function public.finalize_expired_merchant_identity_document(
  p_application_id uuid,
  p_object_path text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.role_applications%rowtype;
begin
  select * into v_application
  from public.role_applications
  where id = p_application_id
    and identity_document_path = p_object_path
    and identity_document_delete_after <= pg_catalog.statement_timestamp()
  for update;

  if not found then
    return false;
  end if;

  perform pg_catalog.set_config('univery.identity_document_operation', 'purge', true);
  update public.role_applications
  set identity_document_path = null,
      identity_document_deleted_at = pg_catalog.statement_timestamp()
  where id = p_application_id;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    null,
    'merchant.identity_document_deleted',
    'role_application',
    p_application_id::text,
    pg_catalog.jsonb_build_object('identity_document_type', v_application.identity_document_type),
    pg_catalog.jsonb_build_object('deleted_at', pg_catalog.statement_timestamp())
  );
  return true;
end;
$$;

revoke all on function public.finalize_expired_merchant_identity_document(uuid, text) from public, anon, authenticated;
grant execute on function public.finalize_expired_merchant_identity_document(uuid, text) to service_role;

drop policy if exists merchant_identity_documents_insert_self on storage.objects;
create policy merchant_identity_documents_insert_self
on storage.objects for insert to authenticated
with check (
  bucket_id = 'merchant-verification-documents'
  and private.is_current_user_active()
  and private.is_valid_merchant_identity_document_path((select auth.uid()), name)
);

drop policy if exists merchant_identity_documents_read_self_or_reviewer on storage.objects;
create policy merchant_identity_documents_read_self_or_reviewer
on storage.objects for select to authenticated
using (
  bucket_id = 'merchant-verification-documents'
  and (
    (
      name like (select auth.uid())::text || '/%'
      and private.is_current_user_not_suspended()
    )
    or private.has_admin_permission('applications')
  )
);

drop policy if exists merchant_identity_documents_delete_unsubmitted on storage.objects;
create policy merchant_identity_documents_delete_unsubmitted
on storage.objects for delete to authenticated
using (
  bucket_id = 'merchant-verification-documents'
  and name like (select auth.uid())::text || '/%'
  and not exists (
    select 1
    from public.role_applications a
    where a.identity_document_path = storage.objects.name
  )
);

drop policy if exists merchant_identity_documents_restrict_select on storage.objects;
create policy merchant_identity_documents_restrict_select
on storage.objects as restrictive for select to authenticated
using (
  bucket_id <> 'merchant-verification-documents'
  or (
    (
      name like (select auth.uid())::text || '/%'
      and private.is_current_user_not_suspended()
    )
    or private.has_admin_permission('applications')
  )
);

drop policy if exists merchant_identity_documents_restrict_insert on storage.objects;
create policy merchant_identity_documents_restrict_insert
on storage.objects as restrictive for insert to authenticated
with check (
  bucket_id <> 'merchant-verification-documents'
  or (
    private.is_current_user_active()
    and private.is_valid_merchant_identity_document_path((select auth.uid()), name)
  )
);

drop policy if exists merchant_identity_documents_restrict_update on storage.objects;
create policy merchant_identity_documents_restrict_update
on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'merchant-verification-documents')
with check (bucket_id <> 'merchant-verification-documents');

drop policy if exists merchant_identity_documents_restrict_delete on storage.objects;
create policy merchant_identity_documents_restrict_delete
on storage.objects as restrictive for delete to authenticated
using (
  bucket_id <> 'merchant-verification-documents'
  or (
    name like (select auth.uid())::text || '/%'
    and not exists (
      select 1
      from public.role_applications a
      where a.identity_document_path = storage.objects.name
    )
  )
);

drop policy if exists merchant_identity_documents_restrict_anon on storage.objects;
create policy merchant_identity_documents_restrict_anon
on storage.objects as restrictive for all to anon
using (bucket_id <> 'merchant-verification-documents')
with check (bucket_id <> 'merchant-verification-documents');
