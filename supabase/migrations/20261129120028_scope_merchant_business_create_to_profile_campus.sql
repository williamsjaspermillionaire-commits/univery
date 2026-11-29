drop policy merchant_businesses_owner_create on public.merchant_businesses;
create policy merchant_businesses_owner_create
on public.merchant_businesses
for insert
to authenticated
with check (
  owner_id=(select auth.uid())
  and status='pending_review'
  and is_open=false
  and private.is_current_user_active()
  and private.has_approved_role('merchant'::public.univery_role)
  and exists(
    select 1 from public.profiles p
    join public.campuses c on c.id=p.campus_id and c.university_id=p.university_id and c.is_active
    join public.universities u on u.id=c.university_id and u.is_active
    where p.id=(select auth.uid())
      and p.campus_id=merchant_businesses.campus_id
      and p.university_id=merchant_businesses.university_id
  )
);
