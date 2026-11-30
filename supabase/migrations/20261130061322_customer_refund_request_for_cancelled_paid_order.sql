create or replace function public.customer_request_refund(p_order_id uuid,p_reason text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_order public.orders%rowtype; v_reason text:=pg_catalog.btrim(coalesce(p_reason,'')); v_id uuid;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if length(v_reason)<5 or length(v_reason)>1000 then raise exception 'Please provide a reason between 5 and 1000 characters'; end if;
 select * into v_order from public.orders where id=p_order_id and customer_id=v_uid for update;
 if not found then raise exception 'Order not found'; end if;
 if v_order.payment_status<>'paid' then raise exception 'Only paid orders can be submitted for refund review'; end if;
 if v_order.status<>'cancelled' then raise exception 'Refund requests are currently limited to cancelled orders'; end if;
 if exists(select 1 from public.refund_requests where order_id=p_order_id and status not in ('rejected')) then raise exception 'A refund request already exists for this order'; end if;
 insert into public.refund_requests(order_id,requester_id,amount_kobo,reason,status) values(p_order_id,v_uid,v_order.total_kobo,v_reason,'requested') returning id into v_id;
 return v_id;
end $$;
revoke all on function public.customer_request_refund(uuid,text) from public,anon;
grant execute on function public.customer_request_refund(uuid,text) to authenticated;