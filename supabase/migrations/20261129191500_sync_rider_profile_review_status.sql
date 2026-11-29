create or replace function private.sync_rider_profile_review_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'rider'
     and old.status = 'pending'
     and new.status in ('approved','rejected') then
    update public.rider_profiles
    set status = case when new.status = 'approved' then 'approved' else 'rejected' end,
        updated_at = pg_catalog.statement_timestamp()
    where user_id = new.user_id
      and campus_id = new.campus_id;
  end if;
  return new;
end;
$$;

revoke all on function private.sync_rider_profile_review_status() from public, anon, authenticated;

drop trigger if exists role_application_sync_rider_profile on public.role_applications;
create trigger role_application_sync_rider_profile
after update of status on public.role_applications
for each row
execute function private.sync_rider_profile_review_status();
