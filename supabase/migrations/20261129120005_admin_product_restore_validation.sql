drop policy products_admin_update on public.products;
create policy products_admin_update
on public.products
for update
to authenticated
using (private.has_admin_permission('products'))
with check (
  private.has_admin_permission('products')
  and (
    not is_available
    or (
      exists (
        select 1 from public.merchant_businesses b
        where b.id = products.business_id
          and b.status = 'approved'
          and b.is_open
      )
      and (
        category_id is null
        or exists (
          select 1 from public.product_categories c
          where c.id = products.category_id
            and c.business_id = products.business_id
            and c.is_active
        )
      )
      and exists (
        select 1 from public.product_inventory inv
        where inv.product_id = products.id
          and inv.business_id = products.business_id
          and inv.on_hand > inv.reserved
      )
    )
  )
);
