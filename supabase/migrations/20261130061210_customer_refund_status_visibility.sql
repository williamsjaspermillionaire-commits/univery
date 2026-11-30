create or replace function public.get_my_refund_requests()
returns table(id uuid,order_id uuid,amount_kobo bigint,reason text,status text,provider_reference text,resolution_note text,created_at timestamptz,updated_at timestamptz)
language sql stable security definer set search_path=''
as $$
 select r.id,r.order_id,r.amount_kobo,r.reason,r.status,r.provider_reference,r.resolution_note,r.created_at,r.updated_at
 from public.refund_requests r
 where r.requester_id=(select auth.uid())
 order by r.created_at desc
$$;
revoke all on function public.get_my_refund_requests() from public,anon;
grant execute on function public.get_my_refund_requests() to authenticated;