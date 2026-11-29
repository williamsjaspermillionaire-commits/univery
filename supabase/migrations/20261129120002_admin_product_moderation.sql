create policy products_admin_update
on public.products
for update
to authenticated
using (private.has_admin_permission('products'))
with check (private.has_admin_permission('products'));
