-- The rider directory view must obey the querying user's underlying RLS
-- policies. This intentionally favors privacy over broad rider-directory
-- visibility until a narrowly scoped, authenticated directory RPC is added.
alter view public.rider_public_profiles set (security_invoker = true);

comment on view public.rider_public_profiles is
  'RLS-invoker rider profile view. Underlying profiles and rider_profiles policies apply to every query.';
