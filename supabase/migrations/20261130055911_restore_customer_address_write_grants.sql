-- Customer address CRUD is protected by the owner-only RLS policy and used by the authenticated customer commerce service.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_addresses TO authenticated;
