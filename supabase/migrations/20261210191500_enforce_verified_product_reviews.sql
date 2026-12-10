create unique index if not exists product_reviews_one_per_order_product
on public.product_reviews(user_id,product_id,order_id)
where order_id is not null;

create or replace function public.validate_customer_product_review()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null or new.user_id<>auth.uid() then
   raise exception 'You can only submit a review for your own account' using errcode='42501';
 end if;
 if new.status<>'pending' then raise exception 'New customer reviews must enter moderation as pending'; end if;
 if new.order_id is null then raise exception 'A completed order is required to submit a review'; end if;
 if not exists(
   select 1 from public.orders o
   join public.order_items i on i.order_id=o.id
   where o.id=new.order_id and o.customer_id=auth.uid()
     and o.status in ('delivered','completed')
     and i.product_id=new.product_id and i.business_id=new.business_id
 ) then raise exception 'A completed delivery containing this product is required' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function public.validate_customer_product_review() from public,anon,authenticated;
drop trigger if exists validate_customer_product_review_before_insert on public.product_reviews;
create trigger validate_customer_product_review_before_insert
before insert on public.product_reviews
for each row execute function public.validate_customer_product_review();