create policy universities_campus_admin_read
on public.universities
for select
to authenticated
using (private.has_admin_permission('campuses'));
