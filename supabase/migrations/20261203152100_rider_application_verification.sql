insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values (
  'rider-application-documents',
  'rider-application-documents',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

alter table public.rider_profiles
  add column if not exists vehicle_make_model text,
  add column if not exists vehicle_color text;

alter table public.rider_profiles
  drop constraint if exists rider_profiles_vehicle_type_check;

alter table public.rider_profiles
  add constraint rider_profiles_vehicle_type_check
  check (vehicle_type in ('foot', 'bicycle', 'motorcycle', 'campus_shuttle'));

drop policy if exists rider_profiles_self_insert on public.rider_profiles;
drop policy if exists rider_profiles_self_update on public.rider_profiles;
drop policy if exists rider_profiles_admin_read on public.rider_profiles;
create policy rider_profiles_admin_read
on public.rider_profiles for select to authenticated
using (private.has_admin_permission('applications'));
revoke insert, update on public.rider_profiles from authenticated;

alter table public.role_applications
  add column if not exists rider_identity_document_path text,
  add column if not exists rider_identity_document_type text,
  add column if not exists rider_face_photo_path text,
  add column if not exists rider_vehicle_photo_path text,
  add column if not exists rider_documents_consent_at timestamptz,
  add column if not exists rider_verified_at timestamptz,
  add column if not exists rider_verified_by uuid references auth.users(id) on delete set null,
  add column if not exists rider_identity_delete_after timestamptz,
  add column if not exists rider_documents_delete_after timestamptz,
  add column if not exists rider_identity_deleted_at timestamptz,
  add column if not exists rider_documents_deleted_at timestamptz;

alter table public.role_applications
  add constraint role_applications_rider_identity_document_type_check
  check (
    rider_identity_document_type is null
    or rider_identity_document_type in ('student_id', 'nin_slip_or_card', 'other_government_id')
  ),
  add constraint role_applications_rider_verification_check
  check (
    (rider_verified_at is null and rider_verified_by is null)
    or (rider_verified_at is not null and rider_verified_by is not null)
  ),
  add constraint role_applications_rider_consent_check
  check (rider_documents_consent_at is null or rider_identity_document_type is not null),
  add constraint role_applications_rider_identity_cleanup_check
  check (
    rider_identity_deleted_at is null
    or (rider_identity_document_path is null and rider_identity_delete_after is not null)
  ),
  add constraint role_applications_rider_documents_cleanup_check
  check (
    rider_documents_deleted_at is null
    or (
      rider_face_photo_path is null
      and rider_vehicle_photo_path is null
      and rider_documents_delete_after is not null
    )
  );

create unique index role_applications_rider_identity_path_idx
  on public.role_applications(rider_identity_document_path)
  where rider_identity_document_path is not null;
create unique index role_applications_rider_face_path_idx
  on public.role_applications(rider_face_photo_path)
  where rider_face_photo_path is not null;
create unique index role_applications_rider_vehicle_path_idx
  on public.role_applications(rider_vehicle_photo_path)
  where rider_vehicle_photo_path is not null;
create index role_applications_rider_document_cleanup_idx
  on public.role_applications(rider_identity_delete_after, rider_documents_delete_after)
  where rider_identity_document_path is not null
     or rider_face_photo_path is not null
     or rider_vehicle_photo_path is not null;

create or replace function private.is_valid_rider_application_document_path(p_owner_id uuid, p_path text)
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
      '/(identity|face|vehicle)-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|jpeg|png|webp)$'
    );
$$;

revoke all on function private.is_valid_rider_application_document_path(uuid, text) from public, anon;
grant execute on function private.is_valid_rider_application_document_path(uuid, text) to authenticated;

create or replace function private.guard_rider_application_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'rider'::public.univery_role
    and coalesce(current_setting('univery.rider_application_operation', true), '') <> 'submit' then
    raise exception 'Submit rider applications through the secure application workflow'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_rider_application_submission() from public, anon, authenticated;
drop trigger if exists role_applications_guard_rider_submission on public.role_applications;
create trigger role_applications_guard_rider_submission
before insert on public.role_applications
for each row execute function private.guard_rider_application_submission();

drop policy if exists rider_application_documents_insert_self on storage.objects;
create policy rider_application_documents_insert_self
on storage.objects for insert to authenticated
with check (
  bucket_id = 'rider-application-documents'
  and private.is_current_user_active()
  and private.is_valid_rider_application_document_path((select auth.uid()), name)
);

drop policy if exists rider_application_documents_read_reviewers on storage.objects;
create policy rider_application_documents_read_reviewers
on storage.objects for select to authenticated
using (
  bucket_id = 'rider-application-documents'
  and private.has_admin_permission('applications')
);

drop policy if exists rider_application_documents_delete_unsubmitted on storage.objects;
create policy rider_application_documents_delete_unsubmitted
on storage.objects for delete to authenticated
using (
  bucket_id = 'rider-application-documents'
  and name like (select auth.uid())::text || '/%'
  and not exists (
    select 1
    from public.role_applications a
    where a.rider_identity_document_path = storage.objects.name
       or a.rider_face_photo_path = storage.objects.name
       or a.rider_vehicle_photo_path = storage.objects.name
  )
);

drop policy if exists rider_application_documents_restrict_select on storage.objects;
create policy rider_application_documents_restrict_select
on storage.objects as restrictive for select to authenticated
using (
  bucket_id <> 'rider-application-documents'
  or private.has_admin_permission('applications')
);

drop policy if exists rider_application_documents_restrict_insert on storage.objects;
create policy rider_application_documents_restrict_insert
on storage.objects as restrictive for insert to authenticated
with check (
  bucket_id <> 'rider-application-documents'
  or (
    private.is_current_user_active()
    and private.is_valid_rider_application_document_path((select auth.uid()), name)
  )
);

drop policy if exists rider_application_documents_restrict_update on storage.objects;
create policy rider_application_documents_restrict_update
on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'rider-application-documents')
with check (bucket_id <> 'rider-application-documents');

drop policy if exists rider_application_documents_restrict_delete on storage.objects;
create policy rider_application_documents_restrict_delete
on storage.objects as restrictive for delete to authenticated
using (
  bucket_id <> 'rider-application-documents'
  or (
    name like (select auth.uid())::text || '/%'
    and not exists (
      select 1
      from public.role_applications a
      where a.rider_identity_document_path = storage.objects.name
         or a.rider_face_photo_path = storage.objects.name
         or a.rider_vehicle_photo_path = storage.objects.name
    )
  )
);

drop policy if exists rider_application_documents_restrict_anon on storage.objects;
create policy rider_application_documents_restrict_anon
on storage.objects as restrictive for all to anon
using (bucket_id <> 'rider-application-documents')
with check (bucket_id <> 'rider-application-documents');

create or replace function public.submit_rider_application(
  p_application_id uuid,
  p_application_details jsonb,
  p_identity_document_type text,
  p_identity_document_path text,
  p_face_photo_path text,
  p_vehicle_photo_path text,
  p_consent boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_university_id uuid;
  v_campus_id uuid;
  v_details jsonb := coalesce(p_application_details, '{}'::jsonb);
  v_full_name text;
  v_phone text;
  v_whatsapp_phone text;
  v_emergency_contact_name text;
  v_emergency_contact_phone text;
  v_whatsapp_same boolean;
  v_vehicle_type text;
  v_vehicle_brand_model text;
  v_vehicle_color text;
  v_vehicle_plate text;
  v_profile_status text;
  v_pending_application boolean := false;
begin
  if v_user_id is null or not private.is_current_user_active() then
    raise exception 'Active sign-in required' using errcode = '42501';
  end if;
  if p_application_id is null
    or pg_catalog.jsonb_typeof(v_details) <> 'object'
    or p_consent is not true then
    raise exception 'Complete the rider application and consent before submitting';
  end if;

  v_full_name := pg_catalog.btrim(coalesce(v_details ->> 'full_name', ''));
  v_phone := pg_catalog.btrim(coalesce(v_details ->> 'phone', ''));
  v_whatsapp_phone := pg_catalog.btrim(coalesce(v_details ->> 'whatsapp_phone', ''));
  v_emergency_contact_name := pg_catalog.btrim(coalesce(v_details ->> 'emergency_contact_name', ''));
  v_emergency_contact_phone := pg_catalog.btrim(coalesce(v_details ->> 'emergency_contact_phone', ''));
  v_vehicle_type := pg_catalog.btrim(coalesce(v_details ->> 'vehicle_type', ''));
  v_vehicle_brand_model := pg_catalog.btrim(coalesce(v_details ->> 'vehicle_brand_model', ''));
  v_vehicle_color := pg_catalog.btrim(coalesce(v_details ->> 'vehicle_color', ''));
  v_vehicle_plate := pg_catalog.upper(pg_catalog.btrim(coalesce(v_details ->> 'vehicle_plate', '')));
  if v_details ? 'whatsapp_same'
    and pg_catalog.jsonb_typeof(v_details -> 'whatsapp_same') <> 'boolean' then
    raise exception 'WhatsApp number preference must be a boolean';
  end if;
  v_whatsapp_same := coalesce((v_details ->> 'whatsapp_same')::boolean, false);

  if pg_catalog.length(v_full_name) not between 2 and 120 then
    raise exception 'Enter your full name as it appears on your ID';
  end if;
  if pg_catalog.length(v_emergency_contact_name) not between 2 and 120
    or v_emergency_contact_phone !~ '^[+]234[789][0-9]{9}$' then
    raise exception 'Enter a valid emergency contact name and Nigerian mobile number';
  end if;
  if v_phone !~ '^[+]234[789][0-9]{9}$'
    or v_whatsapp_phone !~ '^[+]234[789][0-9]{9}$'
    or (v_whatsapp_same and v_whatsapp_phone <> v_phone) then
    raise exception 'Enter valid Nigerian mobile and WhatsApp numbers';
  end if;
  if v_vehicle_type not in ('bicycle', 'motorcycle', 'campus_shuttle')
    or pg_catalog.length(v_vehicle_brand_model) not between 2 and 120
    or pg_catalog.length(v_vehicle_color) not between 2 and 60 then
    raise exception 'Enter valid vehicle type, brand, model, and colour';
  end if;
  if pg_catalog.length(v_vehicle_plate) > 20
    or (v_vehicle_plate <> '' and v_vehicle_plate !~ '^[A-Z0-9 -]+$') then
    raise exception 'Enter a valid vehicle plate number or leave it blank';
  end if;
  if p_identity_document_type is null
    or p_identity_document_type not in ('student_id', 'nin_slip_or_card', 'other_government_id') then
    raise exception 'Choose a supported identity document type';
  end if;
  if not private.is_valid_rider_application_document_path(v_user_id, p_identity_document_path)
    or not private.is_valid_rider_application_document_path(v_user_id, p_face_photo_path)
    or not private.is_valid_rider_application_document_path(v_user_id, p_vehicle_photo_path)
    or p_identity_document_path !~ ('^' || v_user_id::text || '/' || p_application_id::text || '/identity-')
    or p_face_photo_path !~ ('^' || v_user_id::text || '/' || p_application_id::text || '/face-')
    or p_vehicle_photo_path !~ ('^' || v_user_id::text || '/' || p_application_id::text || '/vehicle-')
    or p_identity_document_path = p_face_photo_path
    or p_identity_document_path = p_vehicle_photo_path
    or p_face_photo_path = p_vehicle_photo_path then
    raise exception 'Upload a separate ID, face photo, and vehicle photo securely';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'rider-application-documents'
      and o.name in (p_identity_document_path, p_face_photo_path, p_vehicle_photo_path)
    group by o.bucket_id
    having pg_catalog.count(*) = 3
  ) then
    raise exception 'One or more rider application photos could not be found';
  end if;

  select p.university_id, p.campus_id
  into v_university_id, v_campus_id
  from public.profiles p
  join public.campuses c on c.id = p.campus_id and c.university_id = p.university_id
  join public.universities u on u.id = p.university_id
  where p.id = v_user_id
    and p.onboarding_completed_at is not null
    and c.is_active and u.is_active;
  if not found then
    raise exception 'Complete your university and campus profile before applying';
  end if;
  if private.has_approved_role('rider'::public.univery_role) then
    raise exception 'Rider access is already approved for your account';
  end if;
  perform 1
  from public.role_applications
  where id = p_application_id
    and user_id = v_user_id
    and role = 'rider'::public.univery_role
    and status = 'pending'::public.role_application_status
  for update;
  v_pending_application := found;
  if exists (
    select 1 from public.role_applications
    where user_id = v_user_id
      and role = 'rider'::public.univery_role
      and status = 'pending'::public.role_application_status
      and id <> p_application_id
  ) then
    raise exception 'A rider application is already under review';
  end if;

  select rp.status into v_profile_status
  from public.rider_profiles rp
  where rp.user_id = v_user_id
  for update;
  if found and v_profile_status not in ('pending_review', 'rejected') then
    raise exception 'Your rider profile is not eligible for a new application';
  end if;

  perform pg_catalog.set_config('univery.rider_application_operation', 'submit', true);
  if v_pending_application then
    update public.role_applications
    set university_id = v_university_id,
        campus_id = v_campus_id,
        applicant_note = 'Rider / Delivery Partner application',
        application_details = pg_catalog.jsonb_build_object(
          'full_name', v_full_name,
          'phone', v_phone,
          'whatsapp_phone', v_whatsapp_phone,
          'whatsapp_same', v_whatsapp_same,
          'emergency_contact_name', v_emergency_contact_name,
          'emergency_contact_phone', v_emergency_contact_phone,
          'vehicle_type', v_vehicle_type,
          'vehicle_brand_model', v_vehicle_brand_model,
          'vehicle_color', v_vehicle_color,
          'vehicle_plate', nullif(v_vehicle_plate, '')
        ),
        rider_identity_document_path = p_identity_document_path,
        rider_identity_document_type = p_identity_document_type,
        rider_face_photo_path = p_face_photo_path,
        rider_vehicle_photo_path = p_vehicle_photo_path,
        rider_documents_consent_at = pg_catalog.statement_timestamp(),
        updated_at = pg_catalog.statement_timestamp()
    where id = p_application_id;
  else
    insert into public.role_applications(
      id, user_id, role, university_id, campus_id, applicant_note, application_details,
      rider_identity_document_path, rider_identity_document_type,
      rider_face_photo_path, rider_vehicle_photo_path, rider_documents_consent_at
    )
    values (
      p_application_id, v_user_id, 'rider'::public.univery_role, v_university_id, v_campus_id,
      'Rider / Delivery Partner application',
      pg_catalog.jsonb_build_object(
        'full_name', v_full_name,
        'phone', v_phone,
        'whatsapp_phone', v_whatsapp_phone,
        'whatsapp_same', v_whatsapp_same,
        'emergency_contact_name', v_emergency_contact_name,
        'emergency_contact_phone', v_emergency_contact_phone,
        'vehicle_type', v_vehicle_type,
        'vehicle_brand_model', v_vehicle_brand_model,
        'vehicle_color', v_vehicle_color,
        'vehicle_plate', nullif(v_vehicle_plate, '')
      ),
      p_identity_document_path, p_identity_document_type,
      p_face_photo_path, p_vehicle_photo_path, pg_catalog.statement_timestamp()
    );
  end if;

  insert into public.rider_profiles(
    user_id, campus_id, vehicle_type, vehicle_make_model, vehicle_color,
    emergency_contact_name, emergency_contact_phone, status
  )
  values (
    v_user_id, v_campus_id, v_vehicle_type, v_vehicle_brand_model, v_vehicle_color,
    v_emergency_contact_name, v_emergency_contact_phone, 'pending_review'
  )
  on conflict (user_id) do update
  set campus_id = excluded.campus_id,
      vehicle_type = excluded.vehicle_type,
      vehicle_make_model = excluded.vehicle_make_model,
      vehicle_color = excluded.vehicle_color,
      emergency_contact_name = excluded.emergency_contact_name,
      emergency_contact_phone = excluded.emergency_contact_phone,
      status = 'pending_review',
      is_available = false,
      updated_at = pg_catalog.statement_timestamp()
  where public.rider_profiles.status in ('pending_review', 'rejected');

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, after_state)
  values (
    v_user_id,
    case when v_pending_application then 'rider.application_verification_completed' else 'rider.application_submitted' end,
    'role_application',
    p_application_id::text,
    pg_catalog.jsonb_build_object(
      'vehicle_type', v_vehicle_type,
      'identity_document_type', p_identity_document_type
    )
  );
  return p_application_id;
end;
$$;

revoke all on function public.submit_rider_application(uuid, jsonb, text, text, text, text, boolean) from public, anon;
grant execute on function public.submit_rider_application(uuid, jsonb, text, text, text, text, boolean) to authenticated;

create or replace function private.guard_rider_application_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_operation text := current_setting('univery.rider_application_operation', true);
  v_decision boolean;
begin
  if old.role <> 'rider'::public.univery_role then
    return new;
  end if;

  v_decision := old.status is distinct from new.status
    and new.status in ('approved'::public.role_application_status, 'rejected'::public.role_application_status);

  if new.status = 'approved'::public.role_application_status
    and old.status is distinct from new.status then
    if new.rider_identity_document_path is null
      or new.rider_face_photo_path is null
      or new.rider_vehicle_photo_path is null
      or new.rider_documents_consent_at is null
      or new.rider_verified_at is null then
      raise exception 'A consented rider ID, face, and vehicle photo must be verified before approval';
    end if;
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'rider-application-documents'
        and o.name in (
          new.rider_identity_document_path,
          new.rider_face_photo_path,
          new.rider_vehicle_photo_path
        )
      group by o.bucket_id
      having pg_catalog.count(*) = 3
    ) then
      raise exception 'The verified rider application photos are no longer available';
    end if;
  end if;

  if v_decision then
    new.rider_identity_delete_after :=
      coalesce(new.reviewed_at, pg_catalog.statement_timestamp()) + interval '30 days';
    new.rider_documents_delete_after :=
      case when new.status = 'rejected'::public.role_application_status
        then coalesce(new.reviewed_at, pg_catalog.statement_timestamp()) + interval '30 days'
        else null
      end;
  end if;

  if (
    new.rider_identity_document_path is distinct from old.rider_identity_document_path
    or new.rider_identity_document_type is distinct from old.rider_identity_document_type
    or new.rider_face_photo_path is distinct from old.rider_face_photo_path
    or new.rider_vehicle_photo_path is distinct from old.rider_vehicle_photo_path
    or new.rider_documents_consent_at is distinct from old.rider_documents_consent_at
    or new.rider_verified_at is distinct from old.rider_verified_at
    or new.rider_verified_by is distinct from old.rider_verified_by
  ) and coalesce(v_operation, '') not in ('verify', 'purge', 'submit') then
    raise exception 'Rider identity document changes require the secure review workflow'
      using errcode = '42501';
  end if;

  if (
    new.rider_identity_delete_after is distinct from old.rider_identity_delete_after
    or new.rider_documents_delete_after is distinct from old.rider_documents_delete_after
  ) and coalesce(v_operation, '') not in ('purge', 'retention')
    and not v_decision then
    raise exception 'Rider document retention is managed by the review workflow'
      using errcode = '42501';
  end if;

  if (
    new.rider_identity_deleted_at is distinct from old.rider_identity_deleted_at
    or new.rider_documents_deleted_at is distinct from old.rider_documents_deleted_at
  ) and coalesce(v_operation, '') <> 'purge' then
    raise exception 'Rider document cleanup is managed by the retention workflow'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function private.guard_rider_application_changes() from public, anon, authenticated;
drop trigger if exists role_applications_guard_rider_documents on public.role_applications;
create trigger role_applications_guard_rider_documents
before update on public.role_applications
for each row execute function private.guard_rider_application_changes();

create or replace function public.admin_verify_rider_application_documents(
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

  if not found
    or v_application.role <> 'rider'::public.univery_role
    or v_application.status <> 'pending'::public.role_application_status then
    raise exception 'Pending rider application not found';
  end if;
  if v_application.user_id = (select auth.uid()) then
    raise exception 'Administrators cannot verify their own rider documents' using errcode = '42501';
  end if;
  if v_application.rider_identity_document_path is null
    or v_application.rider_face_photo_path is null
    or v_application.rider_vehicle_photo_path is null
    or v_application.rider_documents_consent_at is null
    or v_application.rider_verified_at is not null then
    raise exception 'Rider application documents are missing or already verified';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'rider-application-documents'
      and o.name in (
        v_application.rider_identity_document_path,
        v_application.rider_face_photo_path,
        v_application.rider_vehicle_photo_path
      )
    group by o.bucket_id
    having pg_catalog.count(*) = 3
  ) then
    raise exception 'One or more rider application photos are no longer available';
  end if;

  perform pg_catalog.set_config('univery.rider_application_operation', 'verify', true);
  update public.role_applications
  set rider_verified_at = pg_catalog.statement_timestamp(),
      rider_verified_by = (select auth.uid())
  where id = p_application_id;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    (select auth.uid()),
    'rider.application_documents_verified',
    'role_application',
    p_application_id::text,
    pg_catalog.jsonb_build_object('rider_verified_at', null),
    pg_catalog.jsonb_build_object(
      'rider_verified_at', pg_catalog.statement_timestamp(),
      'identity_document_type', v_application.rider_identity_document_type,
      'reviewer_note', nullif(pg_catalog.btrim(p_reviewer_note), '')
    )
  );
end;
$$;

revoke all on function public.admin_verify_rider_application_documents(uuid, text) from public, anon;
grant execute on function public.admin_verify_rider_application_documents(uuid, text) to authenticated;

create or replace function private.sync_rider_document_retention()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'rider'::public.univery_role
    and old.status = 'approved'
    and new.status <> 'approved' then
    perform pg_catalog.set_config('univery.rider_application_operation', 'retention', true);
    update public.role_applications
    set rider_documents_delete_after = coalesce(
      rider_documents_delete_after,
      pg_catalog.statement_timestamp() + interval '30 days'
    )
    where user_id = new.user_id
      and role = 'rider'::public.univery_role
      and status = 'approved'::public.role_application_status
      and (rider_face_photo_path is not null or rider_vehicle_photo_path is not null);
  elsif new.role = 'rider'::public.univery_role
    and old.status <> 'approved'
    and new.status = 'approved' then
    perform pg_catalog.set_config('univery.rider_application_operation', 'retention', true);
    update public.role_applications
    set rider_documents_delete_after = null
    where user_id = new.user_id
      and role = 'rider'::public.univery_role
      and status = 'approved'::public.role_application_status
      and (rider_face_photo_path is not null or rider_vehicle_photo_path is not null);
  end if;
  return new;
end;
$$;

revoke all on function private.sync_rider_document_retention() from public, anon, authenticated;
drop trigger if exists user_roles_sync_rider_document_retention on public.user_roles;
create trigger user_roles_sync_rider_document_retention
after update of status on public.user_roles
for each row execute function private.sync_rider_document_retention();

create or replace function private.sync_rider_profile_document_retention()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'approved' and new.status <> 'approved' then
    perform pg_catalog.set_config('univery.rider_application_operation', 'retention', true);
    update public.role_applications
    set rider_documents_delete_after = coalesce(
      rider_documents_delete_after,
      pg_catalog.statement_timestamp() + interval '30 days'
    )
    where user_id = new.user_id
      and role = 'rider'::public.univery_role
      and status = 'approved'::public.role_application_status
      and (rider_face_photo_path is not null or rider_vehicle_photo_path is not null);
  elsif old.status <> 'approved' and new.status = 'approved' then
    perform pg_catalog.set_config('univery.rider_application_operation', 'retention', true);
    update public.role_applications
    set rider_documents_delete_after = null
    where user_id = new.user_id
      and role = 'rider'::public.univery_role
      and status = 'approved'::public.role_application_status
      and (rider_face_photo_path is not null or rider_vehicle_photo_path is not null);
  end if;
  return new;
end;
$$;

revoke all on function private.sync_rider_profile_document_retention() from public, anon, authenticated;
drop trigger if exists rider_profiles_sync_document_retention on public.rider_profiles;
create trigger rider_profiles_sync_document_retention
after update of status on public.rider_profiles
for each row execute function private.sync_rider_profile_document_retention();

create or replace view public.rider_public_profiles
with (security_barrier = true)
as
select
  rp.user_id,
  pg_catalog.split_part(pg_catalog.btrim(p.full_name), ' ', 1) as first_name,
  rp.campus_id,
  rp.vehicle_type,
  rp.vehicle_make_model,
  rp.vehicle_color
from public.rider_profiles rp
join public.profiles p on p.id = rp.user_id
where rp.status = 'approved'
  and p.suspended_at is null
  and private.is_current_user_not_suspended()
  and exists (
    select 1 from public.profiles viewer
    where viewer.id = (select auth.uid())
      and viewer.campus_id = rp.campus_id
  )
  and exists (
    select 1 from public.user_roles ur
    where ur.user_id = rp.user_id
      and ur.role = 'rider'::public.univery_role
      and ur.status = 'approved'
  );

revoke all on public.rider_public_profiles from public, anon;
grant select on public.rider_public_profiles to authenticated;

create or replace function public.list_expired_rider_application_documents()
returns table(application_id uuid, document_kind text, object_path text, object_exists boolean)
language sql
security definer
set search_path = ''
as $$
  select a.id, 'identity'::text, a.rider_identity_document_path, (o.name is not null)
  from public.role_applications a
  left join storage.objects o
    on o.bucket_id = 'rider-application-documents'
    and o.name = a.rider_identity_document_path
  where a.rider_identity_document_path is not null
    and a.rider_identity_delete_after <= pg_catalog.statement_timestamp()
  union all
  select a.id, 'face'::text, a.rider_face_photo_path, (o.name is not null)
  from public.role_applications a
  left join storage.objects o
    on o.bucket_id = 'rider-application-documents'
    and o.name = a.rider_face_photo_path
  where a.rider_face_photo_path is not null
    and a.rider_documents_delete_after <= pg_catalog.statement_timestamp()
  union all
  select a.id, 'vehicle'::text, a.rider_vehicle_photo_path, (o.name is not null)
  from public.role_applications a
  left join storage.objects o
    on o.bucket_id = 'rider-application-documents'
    and o.name = a.rider_vehicle_photo_path
  where a.rider_vehicle_photo_path is not null
    and a.rider_documents_delete_after <= pg_catalog.statement_timestamp()
  union all
  select null::uuid,
    case
      when o.name like '%/identity-%' then 'identity'
      when o.name like '%/face-%' then 'face'
      else 'vehicle'
    end,
    o.name,
    true
  from storage.objects o
  where o.bucket_id = 'rider-application-documents'
    and o.created_at <= pg_catalog.statement_timestamp() - interval '24 hours'
    and o.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/(identity|face|vehicle)-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|jpeg|png|webp)$'
    and not exists (
      select 1 from public.role_applications a
      where a.rider_identity_document_path = o.name
         or a.rider_face_photo_path = o.name
         or a.rider_vehicle_photo_path = o.name
    )
  limit 100;
$$;

revoke all on function public.list_expired_rider_application_documents() from public, anon, authenticated;
grant execute on function public.list_expired_rider_application_documents() to service_role;

create or replace function public.finalize_expired_rider_application_document(
  p_application_id uuid,
  p_document_kind text,
  p_object_path text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.role_applications%rowtype;
  v_now timestamptz := pg_catalog.statement_timestamp();
begin
  if p_document_kind not in ('identity', 'face', 'vehicle') then
    raise exception 'Invalid rider application document kind';
  end if;
  select * into v_application
  from public.role_applications
  where id = p_application_id
  for update;
  if not found then return false; end if;

  perform pg_catalog.set_config('univery.rider_application_operation', 'purge', true);
  if p_document_kind = 'identity'
    and v_application.rider_identity_document_path = p_object_path
    and v_application.rider_identity_delete_after <= v_now then
    update public.role_applications
    set rider_identity_document_path = null,
        rider_identity_deleted_at = v_now
    where id = p_application_id;
  elsif p_document_kind = 'face'
    and v_application.rider_face_photo_path = p_object_path
    and v_application.rider_documents_delete_after <= v_now then
    update public.role_applications
    set rider_face_photo_path = null,
        rider_documents_deleted_at = case
          when v_application.rider_vehicle_photo_path is null then v_now
          else rider_documents_deleted_at
        end
    where id = p_application_id;
  elsif p_document_kind = 'vehicle'
    and v_application.rider_vehicle_photo_path = p_object_path
    and v_application.rider_documents_delete_after <= v_now then
    update public.role_applications
    set rider_vehicle_photo_path = null,
        rider_documents_deleted_at = case
          when v_application.rider_face_photo_path is null then v_now
          else rider_documents_deleted_at
        end
    where id = p_application_id;
  else
    return false;
  end if;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    null,
    'rider.application_document_deleted',
    'role_application',
    p_application_id::text,
    pg_catalog.jsonb_build_object('document_kind', p_document_kind),
    pg_catalog.jsonb_build_object('deleted_at', v_now)
  );
  return true;
end;
$$;

revoke all on function public.finalize_expired_rider_application_document(uuid, text, text) from public, anon, authenticated;
grant execute on function public.finalize_expired_rider_application_document(uuid, text, text) to service_role;
