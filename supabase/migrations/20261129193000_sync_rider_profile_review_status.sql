create or replace function private.sync_rider_application_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'rider' and new.status in ('approved','rejected')
     and old.status is distinct from new.status then
    update public.rider_profiles
    set status = new.status::text,
        updated_at = pg_catalog.statement_timestamp()
    where user_id = new.user_id
      and campus_id = new.campus_id;
  end if;
  return new;
end;
$$;

revoke all on function private.sync_rider_application_status() from public, anon, authenticated;

drop trigger if exists role_application_sync_rider_status on public.role_applications;
create trigger role_application_sync_rider_status
after update of status on public.role_applications
for each row
execute function private.sync_rider_application_status();
