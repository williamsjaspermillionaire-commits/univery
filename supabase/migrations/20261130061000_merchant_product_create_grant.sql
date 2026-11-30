-- Merchants create unpublished product records through the client service.
-- The products_owner_create RLS policy restricts inserts to an active approved merchant's own business.
GRANT INSERT ON public.products TO authenticated;
REVOKE INSERT ON public.products FROM anon;