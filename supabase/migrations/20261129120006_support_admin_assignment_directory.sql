create policy user_roles_support_admin_directory
on public.user_roles
for select
to authenticated
using (
  role = 'admin'::public.univery_role
  and private.has_admin_permission('support')
);
