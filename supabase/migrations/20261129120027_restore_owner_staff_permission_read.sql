create policy admin_staff_permissions_owner_read
on public.admin_staff_permissions
for select
to authenticated
using (
  private.is_univery_owner()
  and private.is_current_user_active()
  and private.has_approved_role('admin'::public.univery_role)
);
