create or replace function public.admin_list_refund_requests()
returns table(id uuid,order_id uuid,requester_id uuid,amount_kobo bigint,reason text,status text,provider_reference text,reviewed_by uuid,reviewed_at timestamptz,resolution_note text,created_at timestamptz,updated_at timestamptz,order_status text,payment_status text,order_reference text)
language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_owner boolean; v_admin boolean; v_finance boolean;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select lower(coalesce(email,''))='williamsjaspermillionaire@gmail.com' into v_owner from auth.users where id=v_uid;
 select exists(select 1 from public.user_roles where user_id=v_uid and role='admin' and status='approved') into v_admin;
 select exists(select 1 from public.admin_staff_permissions where user_id=v_uid and permission in ('finance','*')) into v_finance;
 if not coalesce(v_owner,false) and not (v_admin and v_finance) then raise exception 'Finance permission required' using errcode='42501'; end if;
 return query select r.id,r.order_id,r.requester_id,r.amount_kobo,r.reason,r.status,r.provider_reference,r.reviewed_by,r.reviewed_at,r.resolution_note,r.created_at,r.updated_at,o.status,o.payment_status,o.id::text from public.refund_requests r left join public.orders o on o.id=r.order_id order by r.created_at desc;
end $$;
revoke all on function public.admin_list_refund_requests() from public,anon,authenticated;
grant execute on function public.admin_list_refund_requests() to authenticated;

create or replace function public.admin_update_refund_request(p_refund_id uuid,p_next_status text,p_provider_reference text default null,p_resolution_note text default null)
returns public.refund_requests language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_owner boolean; v_admin boolean; v_finance boolean; v_ref public.refund_requests%rowtype; v_note text:=nullif(pg_catalog.btrim(p_resolution_note),''); v_reference text:=nullif(pg_catalog.btrim(p_provider_reference),'');
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select lower(coalesce(email,''))='williamsjaspermillionaire@gmail.com' into v_owner from auth.users where id=v_uid;
 select exists(select 1 from public.user_roles where user_id=v_uid and role='admin' and status='approved') into v_admin;
 select exists(select 1 from public.admin_staff_permissions where user_id=v_uid and permission in ('finance','*')) into v_finance;
 if not coalesce(v_owner,false) and not (v_admin and v_finance) then raise exception 'Finance permission required' using errcode='42501'; end if;
 select * into v_ref from public.refund_requests where id=p_refund_id for update;
 if not found then raise exception 'Refund request not found'; end if;
 if p_next_status not in ('under_review','approved','rejected','processing','refunded') then raise exception 'Invalid refund status'; end if;
 if not ((v_ref.status='requested' and p_next_status in ('under_review','approved','rejected')) or (v_ref.status='under_review' and p_next_status in ('approved','rejected')) or (v_ref.status='approved' and p_next_status='processing') or (v_ref.status='processing' and p_next_status='refunded')) then raise exception 'Invalid status transition'; end if;
 if p_next_status='refunded' and (v_reference is null or length(v_reference)>200) then raise exception 'Verified refund reference is required'; end if;
 if v_note is not null and length(v_note)>1000 then raise exception 'Resolution note too long'; end if;
 update public.refund_requests set status=p_next_status,provider_reference=coalesce(v_reference,provider_reference),reviewed_by=v_uid,reviewed_at=pg_catalog.now(),resolution_note=coalesce(v_note,resolution_note),updated_at=pg_catalog.now() where id=p_refund_id returning * into v_ref;
 return v_ref;
end $$;
revoke all on function public.admin_update_refund_request(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.admin_update_refund_request(uuid,text,text,text) to authenticated;