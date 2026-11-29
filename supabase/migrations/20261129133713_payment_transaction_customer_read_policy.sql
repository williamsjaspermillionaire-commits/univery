grant select on public.payment_transactions to authenticated;

create policy "customers can read their own payment attempts"
on public.payment_transactions
for select
to authenticated
using ((select auth.uid()) = customer_id);
