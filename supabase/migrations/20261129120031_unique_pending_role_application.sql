create unique index if not exists role_applications_one_pending_per_user_role_idx
on public.role_applications(user_id,role)
where status='pending';
