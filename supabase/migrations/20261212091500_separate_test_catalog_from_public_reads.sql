-- Move the temporary QA catalog boundary into PostgreSQL RLS.
-- Only rows carrying explicit seed markers are classified as test data.
-- Public/ordinary customer reads exclude them; merchant owners and authorized
-- catalog admins retain their existing scoped read paths for QA operations.

alter table public.merchant_businesses
  add column if not exists is_test boolean not null default false;

alter table public.products
  add column if not exists is_test boolean not null default false;

update public.merchant_businesses
set is_test = true
where name ~* '^TEST[[:space:]]*[·:—-]'
   or coalesce(description, '') ilike '%[TEMPORARY TEST SHOP — NOT A REAL MERCHANT]%'
   or coalesce(description, '') ilike '%This fictional listing is seeded for UNIVERY marketplace testing and will be removed before launch.%';

update public.products
set is_test = true
where coalesce(description, '') ilike '%Temporary UNIVERY test-catalog item for browsing, cart, checkout and order-flow QA.%';

-- Keep test classification server-managed. Authenticated merchant clients
-- cannot create or edit the flag to publish a QA row or hide a real listing.
create or replace function private.guard_test_catalog_flags()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.is_test := false;
    elsif new.is_test is distinct from old.is_test then
      raise exception 'Test catalog classification is server-managed'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.guard_test_catalog_flags() from public, anon, authenticated;

drop trigger if exists merchant_businesses_guard_test_flag on public.merchant_businesses;
create trigger merchant_businesses_guard_test_flag
before insert or update of is_test on public.merchant_businesses
for each row execute function private.guard_test_catalog_flags();

drop trigger if exists products_guard_test_flag on public.products;
create trigger products_guard_test_flag
before insert or update of is_test on public.products
for each row execute function private.guard_test_catalog_flags();

-- Public store listing: exclude test businesses.
drop policy if exists merchant_businesses_public_read on public.merchant_businesses;
create policy merchant_businesses_public_read
on public.merchant_businesses
for select
to anon, authenticated
using (
  status = 'approved'
  and is_open
  and not is_test
);

-- Public categories: categories attached to test businesses are not public.
drop policy if exists product_categories_public_read on public.product_categories;
create policy product_categories_public_read
on public.product_categories
for select
to anon, authenticated
using (
  is_active
  and exists (
    select 1
    from public.merchant_businesses b
    where b.id = product_categories.business_id
      and b.status = 'approved'
      and b.is_open
      and not b.is_test
  )
);

-- Public products: hide explicitly test rows and every product of a test store.
drop policy if exists products_public_read on public.products;
create policy products_public_read
on public.products
for select
to anon, authenticated
using (
  is_available
  and not is_test
  and exists (
    select 1
    from public.merchant_businesses b
    where b.id = products.business_id
      and b.status = 'approved'
      and b.is_open
      and not b.is_test
  )
  and (
    category_id is null
    or exists (
      select 1
      from public.product_categories cat
      where cat.id = products.category_id
        and cat.business_id = products.business_id
        and cat.is_active
    )
  )
);
