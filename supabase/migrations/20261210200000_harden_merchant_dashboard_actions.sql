create or replace function public.merchant_list_delivery_zones(p_business_id uuid)
returns table(id uuid,name text,center_latitude numeric,center_longitude numeric,radius_meters integer,is_active boolean,created_at timestamptz)
language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null or not private.is_current_user_active() or not private.has_approved_role('merchant'::public.univery_role) then raise exception 'Approved merchant access required' using errcode='42501'; end if;
 if not exists(select 1 from public.merchant_businesses b where b.id=p_business_id and b.owner_id=v_uid and b.status='approved') then raise exception 'Approved store ownership required' using errcode='42501'; end if;
 return query select z.id,z.name,z.center_latitude,z.center_longitude,z.radius_meters,z.is_active,z.created_at from public.merchant_delivery_zones z where z.business_id=p_business_id order by z.created_at desc;
end $$;
revoke all on function public.merchant_list_delivery_zones(uuid) from public,anon,authenticated;
grant execute on function public.merchant_list_delivery_zones(uuid) to authenticated;

create or replace function public.merchant_reply_product_review(p_review_id uuid,p_reply text)
returns public.product_reviews language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_reply text:=pg_catalog.btrim(coalesce(p_reply,'')); v_review public.product_reviews%rowtype;
begin
 if v_uid is null or not private.is_current_user_active() or not private.has_approved_role('merchant'::public.univery_role) then raise exception 'Approved merchant access required' using errcode='42501'; end if;
 if length(v_reply)<2 or length(v_reply)>1000 then raise exception 'Reply must be 2 to 1,000 characters'; end if;
 update public.product_reviews r set merchant_reply=v_reply,replied_at=pg_catalog.now(),updated_at=pg_catalog.now()
 from public.merchant_businesses b where r.id=p_review_id and b.id=r.business_id and b.owner_id=v_uid and b.status='approved' and r.status='published' returning r.* into v_review;
 if not found then raise exception 'Published review not found for your approved store' using errcode='42501'; end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,after_state) values(v_uid,'merchant.product_review_replied','product_reviews',p_review_id::text,pg_catalog.jsonb_build_object('business_id',v_review.business_id,'review_id',v_review.id));
 return v_review;
end $$;
revoke all on function public.merchant_reply_product_review(uuid,text) from public,anon,authenticated;
grant execute on function public.merchant_reply_product_review(uuid,text) to authenticated;