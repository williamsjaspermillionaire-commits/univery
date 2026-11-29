create or replace function private.sync_rider_profile_review_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_body text;
begin
  if old.status = 'pending' and new.status in ('approved','rejected') then
    if new.role = 'rider' then
      update public.rider_profiles
      set status = case when new.status = 'approved' then 'approved' else 'rejected' end,
          updated_at = pg_catalog.statement_timestamp()
      where user_id = new.user_id
        and campus_id = new.campus_id;
    end if;

    v_title := case when new.status = 'approved' then 'Application approved' else 'Application update' end;
    v_body := case
      when new.status = 'rejected' then 'Your ' || new.role::text || ' application was not approved. Check your application details or contact support.'
      when new.role = 'merchant' then 'Your merchant access is approved. Your storefront is awaiting a separate operations review.'
      when new.role = 'rider' then 'Your rider access is approved. You can now sign in and share your live location when on duty.'
      else 'Your ' || new.role::text || ' access is now approved.'
    end;

    insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)
    values(new.user_id,v_title,v_body,'application_status','role_application',new.id);
  end if;
  return new;
end;
$$;

revoke all on function private.sync_rider_profile_review_status() from public, anon, authenticated;

create or replace function private.notify_merchant_store_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_body text;
begin
  if old.status is distinct from new.status and new.status in ('approved','rejected','suspended') then
    v_title := case new.status
      when 'approved' then 'Store approved'
      when 'rejected' then 'Store review update'
      else 'Store suspended'
    end;
    v_body := case new.status
      when 'approved' then 'Your storefront has passed operations review. Add products and open your store when ready.'
      when 'rejected' then 'Your storefront was not approved. Contact support for the review details.'
      else 'Your storefront has been suspended. Contact UNIVERY support for assistance.'
    end;
    insert into public.user_notifications(user_id,title,body,kind,entity_type,entity_id)
    values(new.owner_id,v_title,v_body,'merchant_status','merchant_business',new.id);
  end if;
  return new;
end;
$$;

revoke all on function private.notify_merchant_store_review() from public, anon, authenticated;

drop trigger if exists merchant_business_notify_review on public.merchant_businesses;
create trigger merchant_business_notify_review
after update of status on public.merchant_businesses
for each row
execute function private.notify_merchant_store_review();
