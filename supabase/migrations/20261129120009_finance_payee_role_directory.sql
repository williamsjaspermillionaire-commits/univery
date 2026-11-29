create policy user_roles_finance_payee_directory
on public.user_roles
for select
to authenticated
using (
  role in ('merchant'::public.univery_role, 'rider'::public.univery_role, 'influencer'::public.univery_role)
  and private.has_admin_permission('finance')
);
