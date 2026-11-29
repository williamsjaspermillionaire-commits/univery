-- The verified UNIVERY owner account is provisioned as a private admin and does not complete customer onboarding.
-- Keep the normal active-account checks for all other users and all non-admin roles.
create or replace function private.has_approved_role(p_role public.univery_role)
returns boolean
language sql stable security definer
set search_path to ''
as $function$
  select
    (
      (select private.is_current_user_active())
      or (
        p_role='admin'::public.univery_role
        and (select private.is_univery_owner())
        and exists (
          select 1
          from auth.users u
          join public.profiles p on p.id=u.id
          where u.id=(select auth.uid())
            and u.email_confirmed_at is not null
            and p.suspended_at is null
        )
      )
    )
    and exists (
      select 1 from public.user_roles ur
      where ur.user_id=(select auth.uid())
        and ur.role=p_role
        and ur.status='approved'
    );
$function$;

create or replace function private.has_admin_permission(p_permission text)
returns boolean
language sql stable security definer
set search_path to ''
as $function$
  select
    (select private.has_approved_role('admin'::public.univery_role))
    and (
      (select private.is_univery_owner())
      or exists (
        select 1 from public.admin_staff_permissions sp
        where sp.user_id=(select auth.uid())
          and sp.permission in (p_permission,'*')
      )
    );
$function$;
