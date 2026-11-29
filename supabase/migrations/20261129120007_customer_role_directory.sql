create policy user_roles_customers_directory
on public.user_roles
for select
to authenticated
using (
  role = 'customer'::public.univery_role
  and private.has_admin_permission('customers')
);
