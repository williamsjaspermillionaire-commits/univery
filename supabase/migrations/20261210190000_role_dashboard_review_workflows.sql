create or replace function public.admin_list_product_reviews()
returns table(id uuid,product_id uuid,business_id uuid,user_id uuid,order_id uuid,rating smallint,title text,body text,status text,merchant_reply text,created_at timestamptz,product_name text,business_name text)
language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_owner boolean; v_admin boolean; v_products boolean;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select lower(coalesce(email,''))='williamsjaspermillionaire@gmail.com' into v_owner from auth.users where id=v_uid;
 select exists(select 1 from public.user_roles where user_id=v_uid and role='admin' and status='approved') into v_admin;
 select exists(select 1 from public.admin_staff_permissions where user_id=v_uid and permission in ('products','*')) into v_products;
 if not coalesce(v_owner,false) and not (v_admin and v_products) then raise exception 'Product moderation permission required' using errcode='42501'; end if;
 return query select r.id,r.product_id,r.business_id,r.user_id,r.order_id,r.rating,r.title,r.body,r.status,r.merchant_reply,r.created_at,p.name,b.name
 from public.product_reviews r join public.products p on p.id=r.product_id join public.merchant_businesses b on b.id=r.business_id
 order by case when r.status='pending' then 0 else 1 end,r.created_at desc limit 1000;
end $$;
revoke all on function public.admin_list_product_reviews() from public,anon,authenticated;
grant execute on function public.admin_list_product_reviews() to authenticated;

create or replace function public.admin_update_product_review(p_review_id uuid,p_next_status text)
returns public.product_reviews language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_owner boolean; v_admin boolean; v_products boolean; v_review public.product_reviews%rowtype;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select lower(coalesce(email,''))='williamsjaspermillionaire@gmail.com' into v_owner from auth.users where id=v_uid;
 select exists(select 1 from public.user_roles where user_id=v_uid and role='admin' and status='approved') into v_admin;
 select exists(select 1 from public.admin_staff_permissions where user_id=v_uid and permission in ('products','*')) into v_products;
 if not coalesce(v_owner,false) and not (v_admin and v_products) then raise exception 'Product moderation permission required' using errcode='42501'; end if;
 if p_next_status not in ('published','rejected') then raise exception 'Invalid review decision'; end if;
 select * into v_review from public.product_reviews where id=p_review_id for update;
 if not found then raise exception 'Review not found'; end if;
 if v_review.status not in ('pending','published','rejected') then raise exception 'Review cannot be moderated'; end if;
 update public.product_reviews set status=p_next_status,updated_at=pg_catalog.now() where id=p_review_id returning * into v_review;
 return v_review;
end $$;
revoke all on function public.admin_update_product_review(uuid,text) from public,anon,authenticated;
grant execute on function public.admin_update_product_review(uuid,text) to authenticated;

create or replace function public.merchant_list_product_reviews(p_business_id uuid)
returns table(id uuid,product_id uuid,product_name text,rating smallint,title text,body text,status text,merchant_reply text,created_at timestamptz)
language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if not exists(select 1 from public.merchant_businesses b where b.id=p_business_id and b.owner_id=v_uid and b.status='approved') then
   raise exception 'Approved store ownership required' using errcode='42501';
 end if;
 return query select r.id,r.product_id,p.name,r.rating,r.title,r.body,r.status,r.merchant_reply,r.created_at
 from public.product_reviews r join public.products p on p.id=r.product_id
 where r.business_id=p_business_id and r.status='published'
 order by r.created_at desc limit 500;
end $$;
revoke all on function public.merchant_list_product_reviews(uuid) from public,anon,authenticated;
grant execute on function public.merchant_list_product_reviews(uuid) to authenticated;

create or replace function public.merchant_reply_product_review(p_review_id uuid,p_reply text)
returns public.product_reviews language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_reply text:=pg_catalog.btrim(coalesce(p_reply,'')); v_review public.product_reviews%rowtype;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if length(v_reply)<2 or length(v_reply)>1000 then raise exception 'Reply must be 2 to 1,000 characters'; end if;
 update public.product_reviews r set merchant_reply=v_reply,replied_at=pg_catalog.now(),updated_at=pg_catalog.now()
 from public.merchant_businesses b
 where r.id=p_review_id and b.id=r.business_id and b.owner_id=v_uid and b.status='approved' and r.status='published'
 returning r.* into v_review;
 if not found then raise exception 'Published review not found for your approved store' using errcode='42501'; end if;
 return v_review;
end $$;
revoke all on function public.merchant_reply_product_review(uuid,text) from public,anon,authenticated;
grant execute on function public.merchant_reply_product_review(uuid,text) to authenticated;
