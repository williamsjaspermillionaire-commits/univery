create policy universities_admin_insert
on public.universities
for insert
to authenticated
with check (private.has_admin_permission('universities'));

create policy universities_admin_update
on public.universities
for update
to authenticated
using (private.has_admin_permission('universities'))
with check (private.has_admin_permission('universities'));

create policy campuses_admin_insert
on public.campuses
for insert
to authenticated
with check (private.has_admin_permission('campuses'));

create policy campuses_admin_update
on public.campuses
for update
to authenticated
using (private.has_admin_permission('campuses'))
with check (private.has_admin_permission('campuses'));
