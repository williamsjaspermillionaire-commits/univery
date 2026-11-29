drop policy user_roles_read_self_or_admin on public.user_roles;
create policy user_roles_read_self_or_admin
on public.user_roles
for select
to authenticated
using (
  (
    (select private.is_current_user_not_suspended())
    and user_id = (select auth.uid())
  )
  or private.has_admin_permission('staff')
  or (
    private.has_admin_permission('applications')
    and role in ('merchant'::public.univery_role, 'rider'::public.univery_role)
  )
  or (
    private.has_admin_permission('influencers')
    and role = 'influencer'::public.univery_role
  )
  or (
    private.has_admin_permission('orders')
    and role = 'rider'::public.univery_role
  )
  or (
    private.has_admin_permission('live_deliveries')
    and role = 'rider'::public.univery_role
  )
);
