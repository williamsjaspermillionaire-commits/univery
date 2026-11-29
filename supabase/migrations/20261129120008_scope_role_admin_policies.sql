drop policy user_roles_admin_activate on public.user_roles;
create policy user_roles_admin_activate
on public.user_roles
for insert
to authenticated
with check (
  (
    role in ('merchant'::public.univery_role, 'rider'::public.univery_role)
    and private.has_admin_permission('applications')
  )
  or (
    role = 'influencer'::public.univery_role
    and private.has_admin_permission('influencers')
  )
);

drop policy user_roles_admin_update_activate on public.user_roles;
create policy user_roles_admin_update_activate
on public.user_roles
for update
to authenticated
using (
  (
    role in ('merchant'::public.univery_role, 'rider'::public.univery_role)
    and private.has_admin_permission('applications')
  )
  or (
    role = 'influencer'::public.univery_role
    and private.has_admin_permission('influencers')
  )
)
with check (
  (
    role in ('merchant'::public.univery_role, 'rider'::public.univery_role)
    and private.has_admin_permission('applications')
  )
  or (
    role = 'influencer'::public.univery_role
    and private.has_admin_permission('influencers')
  )
);
