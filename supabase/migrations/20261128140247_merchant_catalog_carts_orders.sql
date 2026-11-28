-- UNIVERY commerce foundation: merchant stores, catalog, carts and guarded orders.
-- Orders are created as awaiting_payment. Payment and order fulfillment state changes
-- are reserved for trusted server-side integrations; no client can mark an order paid.

create table public.merchant_businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  university_id uuid not null references public.universities(id) on delete restrict,
  campus_id uuid not null,
  name text not null check (length(trim(name)) between 2 and 160),
  slug text not null unique check (slug = lower(slug) and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (description is null or length(description) <= 2000),
  business_type text not null check (business_type in ('food', 'grocery', 'drinks', 'services', 'other')),
  public_address text check (public_address is null or length(public_address) <= 500),
  logo_path text,
  cover_path text,
  delivery_fee_kobo bigint not null default 0 check (delivery_fee_kobo between 0 and 1000000000000),
  status text not null default 'pending_review'
    check (status in ('pending_review', 'approved', 'rejected', 'suspended')),
  is_open boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint merchant_businesses_campus_university_fk
    foreign key (campus_id, university_id) references public.campuses(id, university_id) on delete restrict,
  constraint merchant_businesses_id_campus_unique unique (id, campus_id)
);

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.merchant_businesses(id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 100),
  slug text not null check (slug = lower(slug) and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  is_active boolean not null default true,
  sort_order integer not null default 0 check (sort_order between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_categories_business_slug_unique unique (business_id, slug),
  constraint product_categories_id_business_unique unique (id, business_id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.merchant_businesses(id) on delete restrict,
  category_id uuid,
  name text not null check (length(trim(name)) between 2 and 160),
  slug text not null check (slug = lower(slug) and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (description is null or length(description) <= 3000),
  price_kobo bigint not null check (price_kobo between 1 and 1000000000000),
  sku text check (sku is null or length(trim(sku)) between 1 and 80),
  image_path text,
  is_available boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_business_slug_unique unique (business_id, slug),
  constraint products_id_business_unique unique (id, business_id),
  constraint products_category_business_fk
    foreign key (category_id, business_id) references public.product_categories(id, business_id) on delete restrict
);

create unique index products_business_sku_unique_idx
  on public.products (business_id, lower(sku)) where sku is not null;

-- Inventory is private to the merchant and trusted backend. Public catalog queries
-- expose availability only, never stock counts or reservation totals.
create table public.product_inventory (
  product_id uuid primary key,
  business_id uuid not null,
  on_hand integer not null default 0 check (on_hand between 0 and 1000000000),
  reserved integer not null default 0 check (reserved between 0 and 1000000000),
  updated_at timestamptz not null default now(),
  constraint product_inventory_reserved_lte_on_hand check (reserved <= on_hand),
  constraint product_inventory_product_business_fk
    foreign key (product_id, business_id) references public.products(id, business_id) on delete restrict
);

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete restrict,
  label text not null check (length(trim(label)) between 2 and 80),
  address_line1 text not null check (length(trim(address_line1)) between 2 and 300),
  address_line2 text check (address_line2 is null or length(address_line2) <= 300),
  delivery_instructions text check (delivery_instructions is null or length(delivery_instructions) <= 1000),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_addresses_id_owner_campus_unique unique (id, customer_id, campus_id)
);

create unique index customer_addresses_one_default_idx
  on public.customer_addresses (customer_id) where is_default;

create table public.shopping_carts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  business_id uuid not null references public.merchant_businesses(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shopping_carts_customer_business_unique unique (customer_id, business_id),
  constraint shopping_carts_id_business_unique unique (id, business_id)
);

create table public.shopping_cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null,
  business_id uuid not null,
  product_id uuid not null,
  quantity integer not null check (quantity between 1 and 99),
  note text check (note is null or length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shopping_cart_items_cart_product_unique unique (cart_id, product_id),
  constraint shopping_cart_items_cart_business_fk
    foreign key (cart_id, business_id) references public.shopping_carts(id, business_id) on delete cascade,
  constraint shopping_cart_items_product_business_fk
    foreign key (product_id, business_id) references public.products(id, business_id) on delete restrict
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references auth.users(id) on delete set null,
  business_id uuid not null,
  campus_id uuid not null,
  delivery_address_id uuid references public.customer_addresses(id) on delete set null,
  delivery_address_snapshot jsonb not null check (jsonb_typeof(delivery_address_snapshot) = 'object'),
  customer_note text check (customer_note is null or length(customer_note) <= 1000),
  status text not null default 'awaiting_payment' check (status in (
    'awaiting_payment', 'placed', 'merchant_accepted', 'preparing', 'ready_for_pickup',
    'rider_assigned', 'picked_up', 'in_transit', 'delivered', 'completed', 'cancelled'
  )),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  subtotal_kobo bigint not null check (subtotal_kobo >= 0),
  delivery_fee_kobo bigint not null check (delivery_fee_kobo >= 0),
  service_fee_kobo bigint not null check (service_fee_kobo >= 0),
  total_kobo bigint generated always as (subtotal_kobo + delivery_fee_kobo + service_fee_kobo) stored,
  payment_expires_at timestamptz not null default (now() + interval '15 minutes'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_id_business_unique unique (id, business_id),
  constraint orders_business_campus_fk
    foreign key (business_id, campus_id) references public.merchant_businesses(id, campus_id) on delete restrict
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  business_id uuid not null,
  product_id uuid not null,
  product_name text not null check (length(trim(product_name)) between 2 and 160),
  sku_snapshot text,
  image_path_snapshot text,
  quantity integer not null check (quantity between 1 and 99),
  unit_price_kobo bigint not null check (unit_price_kobo between 1 and 1000000000000),
  line_total_kobo bigint generated always as (quantity::bigint * unit_price_kobo) stored,
  created_at timestamptz not null default now(),
  constraint order_items_order_business_fk
    foreign key (order_id, business_id) references public.orders(id, business_id) on delete cascade,
  constraint order_items_product_business_fk
    foreign key (product_id, business_id) references public.products(id, business_id) on delete restrict
);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  from_status text,
  to_status text not null,
  from_payment_status text,
  to_payment_status text not null,
  created_at timestamptz not null default now(),
  check (from_status is null or from_status in (
    'awaiting_payment', 'placed', 'merchant_accepted', 'preparing', 'ready_for_pickup',
    'rider_assigned', 'picked_up', 'in_transit', 'delivered', 'completed', 'cancelled'
  )),
  check (to_status in (
    'awaiting_payment', 'placed', 'merchant_accepted', 'preparing', 'ready_for_pickup',
    'rider_assigned', 'picked_up', 'in_transit', 'delivered', 'completed', 'cancelled'
  )),
  check (from_payment_status is null or from_payment_status in ('pending', 'paid', 'failed', 'refunded')),
  check (to_payment_status in ('pending', 'paid', 'failed', 'refunded'))
);

create index merchant_businesses_owner_status_idx on public.merchant_businesses (owner_id, status);
create index merchant_businesses_campus_status_idx on public.merchant_businesses (university_id, campus_id, status);
create index merchant_businesses_campus_university_fk_idx on public.merchant_businesses (campus_id, university_id);
create index product_categories_business_active_idx on public.product_categories (business_id, is_active, sort_order);
create index products_category_business_fk_idx on public.products (category_id, business_id) where category_id is not null;
create index products_public_catalog_idx on public.products (business_id, is_available, category_id);
create index product_inventory_business_idx on public.product_inventory (business_id, product_id);
create index product_inventory_product_business_fk_idx on public.product_inventory (product_id, business_id);
create index customer_addresses_owner_campus_idx on public.customer_addresses (customer_id, campus_id);
create index customer_addresses_campus_fk_idx on public.customer_addresses (campus_id);
create index shopping_carts_business_idx on public.shopping_carts (business_id, customer_id);
create index shopping_cart_items_cart_business_fk_idx on public.shopping_cart_items (cart_id, business_id);
create index shopping_cart_items_product_idx on public.shopping_cart_items (product_id, business_id);
create index orders_customer_created_idx on public.orders (customer_id, created_at desc);
create index orders_business_status_created_idx on public.orders (business_id, status, created_at desc);
create index orders_campus_status_created_idx on public.orders (campus_id, status, created_at desc);
create index orders_expiry_idx on public.orders (payment_expires_at) where status = 'awaiting_payment';
create index orders_delivery_address_idx on public.orders (delivery_address_id) where delivery_address_id is not null;
create index orders_business_campus_fk_idx on public.orders (business_id, campus_id);
create index order_items_order_business_fk_idx on public.order_items (order_id, business_id);
create index order_items_order_idx on public.order_items (order_id, created_at);
create index order_items_product_idx on public.order_items (product_id, business_id);
create index order_events_order_created_idx on public.order_events (order_id, created_at desc);
create index order_events_actor_created_idx on public.order_events (actor_id, created_at desc) where actor_id is not null;

-- Suspended or incomplete accounts must not continue using authenticated commerce
-- paths just because their browser still holds a valid JWT.
create or replace function private.is_current_user_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p.suspended_at is null
    from public.profiles as p
    where p.id = (select auth.uid())
  ), false);
$$;
revoke all on function private.is_current_user_active() from public, anon;
grant execute on function private.is_current_user_active() to authenticated;

create or replace function private.commerce_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.statement_timestamp();
  return new;
end;
$$;
revoke all on function private.commerce_set_updated_at() from public, anon, authenticated;

create trigger merchant_businesses_set_updated_at before update on public.merchant_businesses
for each row execute function private.commerce_set_updated_at();
create trigger product_categories_set_updated_at before update on public.product_categories
for each row execute function private.commerce_set_updated_at();
create trigger products_set_updated_at before update on public.products
for each row execute function private.commerce_set_updated_at();
create trigger product_inventory_set_updated_at before update on public.product_inventory
for each row execute function private.commerce_set_updated_at();
create trigger customer_addresses_set_updated_at before update on public.customer_addresses
for each row execute function private.commerce_set_updated_at();
create trigger shopping_carts_set_updated_at before update on public.shopping_carts
for each row execute function private.commerce_set_updated_at();
create trigger shopping_cart_items_set_updated_at before update on public.shopping_cart_items
for each row execute function private.commerce_set_updated_at();
create trigger orders_set_updated_at before update on public.orders
for each row execute function private.commerce_set_updated_at();

create or replace function private.initialize_product_inventory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.product_inventory (product_id, business_id)
  values (new.id, new.business_id);
  return new;
end;
$$;
revoke all on function private.initialize_product_inventory() from public, anon, authenticated;

create trigger products_initialize_inventory after insert on public.products
for each row execute function private.initialize_product_inventory();

create or replace function private.sync_product_availability()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.on_hand <= new.reserved then
    update public.products as p
    set is_available = false
    where p.id = new.product_id and p.business_id = new.business_id and p.is_available;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_product_availability() from public, anon, authenticated;

create trigger product_inventory_sync_availability after insert or update of on_hand, reserved
on public.product_inventory for each row execute function private.sync_product_availability();

create or replace function private.guard_order_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.payment_status is distinct from old.payment_status then
    if not (
      (old.payment_status = 'pending' and new.payment_status = 'paid' and new.status = 'placed')
      or (old.payment_status = 'pending' and new.payment_status = 'failed' and new.status in ('awaiting_payment', 'cancelled'))
      or (old.payment_status = 'paid' and new.payment_status = 'refunded' and new.status = 'cancelled')
    ) then
      raise exception 'That payment status transition is not allowed';
    end if;
  end if;

  if new.status is distinct from old.status and not (
    (old.status = 'awaiting_payment' and new.status = 'placed' and new.payment_status = 'paid')
    or (old.status = 'awaiting_payment' and new.status = 'cancelled' and new.payment_status in ('pending', 'failed'))
    or (old.status = 'placed' and new.status = 'merchant_accepted' and new.payment_status = 'paid')
    or (old.status = 'placed' and new.status = 'cancelled' and new.payment_status = 'refunded')
    or (old.status = 'merchant_accepted' and new.status = 'preparing' and new.payment_status = 'paid')
    or (old.status = 'merchant_accepted' and new.status = 'cancelled' and new.payment_status = 'refunded')
    or (old.status = 'preparing' and new.status = 'ready_for_pickup' and new.payment_status = 'paid')
    or (old.status = 'preparing' and new.status = 'cancelled' and new.payment_status = 'refunded')
    or (old.status = 'ready_for_pickup' and new.status = 'rider_assigned' and new.payment_status = 'paid')
    or (old.status = 'rider_assigned' and new.status = 'picked_up' and new.payment_status = 'paid')
    or (old.status = 'picked_up' and new.status = 'in_transit' and new.payment_status = 'paid')
    or (old.status = 'in_transit' and new.status = 'delivered' and new.payment_status = 'paid')
    or (old.status = 'delivered' and new.status = 'completed' and new.payment_status = 'paid')
  ) then
    raise exception 'That order status transition is not allowed';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_order_transition() from public, anon, authenticated;

create trigger orders_guard_transition before update of status, payment_status on public.orders
for each row execute function private.guard_order_transition();

create or replace function private.record_order_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_events (order_id, actor_id, from_status, to_status, from_payment_status, to_payment_status)
    values (new.id, auth.uid(), null, new.status, null, new.payment_status);
  elsif new.status is distinct from old.status or new.payment_status is distinct from old.payment_status then
    insert into public.order_events (order_id, actor_id, from_status, to_status, from_payment_status, to_payment_status)
    values (new.id, auth.uid(), old.status, new.status, old.payment_status, new.payment_status);
  end if;
  return new;
end;
$$;
revoke all on function private.record_order_event() from public, anon, authenticated;

create trigger orders_record_event after insert or update of status, payment_status on public.orders
for each row execute function private.record_order_event();

create or replace function private.apply_order_inventory_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
begin
  if new.status = 'cancelled' and old.status is distinct from new.status then
    for v_item in
      select oi.product_id, oi.business_id, oi.quantity
      from public.order_items as oi
      where oi.order_id = new.id
    loop
      update public.product_inventory as inv
      set reserved = inv.reserved - v_item.quantity
      where inv.product_id = v_item.product_id
        and inv.business_id = v_item.business_id
        and inv.reserved >= v_item.quantity;
      if not found then
        raise exception 'Order inventory reservation is inconsistent';
      end if;
    end loop;
  elsif new.status = 'completed' and old.status is distinct from new.status then
    for v_item in
      select oi.product_id, oi.business_id, oi.quantity
      from public.order_items as oi
      where oi.order_id = new.id
    loop
      update public.product_inventory as inv
      set on_hand = inv.on_hand - v_item.quantity,
          reserved = inv.reserved - v_item.quantity
      where inv.product_id = v_item.product_id
        and inv.business_id = v_item.business_id
        and inv.reserved >= v_item.quantity
        and inv.on_hand >= v_item.quantity;
      if not found then
        raise exception 'Order inventory reservation is inconsistent';
      end if;
    end loop;
  end if;
  return new;
end;
$$;
revoke all on function private.apply_order_inventory_transition() from public, anon, authenticated;

create trigger orders_apply_inventory_transition after update of status on public.orders
for each row execute function private.apply_order_inventory_transition();

create or replace function public.review_merchant_business(
  p_business_id uuid,
  p_decision text,
  p_reviewer_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not private.is_current_user_active()
    or not private.has_approved_role('admin'::public.univery_role) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected', 'suspended') then
    raise exception 'Invalid business decision';
  end if;
  if p_reviewer_note is not null and length(p_reviewer_note) > 1200 then
    raise exception 'Reviewer note is too long';
  end if;

  select b.status into v_status
  from public.merchant_businesses as b
  where b.id = p_business_id
  for update;
  if not found then
    raise exception 'Business not found';
  end if;
  if not (
    (v_status = 'pending_review' and p_decision in ('approved', 'rejected'))
    or (v_status = 'approved' and p_decision = 'suspended')
    or (v_status = 'suspended' and p_decision = 'approved')
  ) then
    raise exception 'That business review transition is not allowed';
  end if;

  update public.merchant_businesses
  set status = p_decision,
      is_open = case when p_decision in ('rejected', 'suspended') then false else is_open end
  where id = p_business_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
  values (
    (select auth.uid()),
    'merchant_business.' || p_decision,
    'merchant_business',
    p_business_id::text,
    jsonb_build_object('status', v_status),
    jsonb_build_object('status', p_decision, 'reviewer_note', p_reviewer_note)
  );
end;
$$;
revoke all on function public.review_merchant_business(uuid, text, text) from public, anon;
grant execute on function public.review_merchant_business(uuid, text, text) to authenticated;

create or replace function public.resubmit_merchant_business(p_business_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_current_user_active()
    or not private.has_approved_role('merchant'::public.univery_role) then
    raise exception 'Approved merchant access required' using errcode = '42501';
  end if;
  update public.merchant_businesses
  set status = 'pending_review', is_open = false
  where id = p_business_id
    and owner_id = (select auth.uid())
    and status = 'rejected';
  if not found then
    raise exception 'Rejected business not found';
  end if;
end;
$$;
revoke all on function public.resubmit_merchant_business(uuid) from public, anon;
grant execute on function public.resubmit_merchant_business(uuid) to authenticated;

create or replace function public.create_order_from_cart(
  p_cart_id uuid,
  p_address_id uuid,
  p_customer_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_cart public.shopping_carts%rowtype;
  v_business public.merchant_businesses%rowtype;
  v_address public.customer_addresses%rowtype;
  v_item record;
  v_order_id uuid := pg_catalog.gen_random_uuid();
  v_subtotal bigint := 0;
  v_service_fee bigint := 0;
  v_cart_item_count integer := 0;
  v_processed_item_count integer := 0;
begin
  if v_user_id is null or not private.is_current_user_active()
    or not private.has_approved_role('customer'::public.univery_role) then
    raise exception 'Active customer access required' using errcode = '42501';
  end if;
  if p_customer_note is not null and length(p_customer_note) > 1000 then
    raise exception 'Customer note is too long';
  end if;

  select c.* into v_cart
  from public.shopping_carts as c
  where c.id = p_cart_id and c.customer_id = v_user_id
  for update;
  if not found then
    raise exception 'Cart not found';
  end if;

  select b.* into v_business
  from public.merchant_businesses as b
  where b.id = v_cart.business_id
  for share;
  if not found or v_business.status <> 'approved' or not v_business.is_open then
    raise exception 'This business is not accepting orders';
  end if;

  select a.* into v_address
  from public.customer_addresses as a
  where a.id = p_address_id
    and a.customer_id = v_user_id
    and a.campus_id = v_business.campus_id
  for share;
  if not found then
    raise exception 'Choose a delivery address in this business campus';
  end if;

  select count(*)::integer into v_cart_item_count
  from public.shopping_cart_items as ci
  where ci.cart_id = v_cart.id;
  if v_cart_item_count = 0 then
    raise exception 'Your cart is empty';
  end if;

  for v_item in
    select ci.product_id, ci.quantity, p.name as product_name, p.sku, p.image_path,
      p.price_kobo, p.is_available, inv.on_hand, inv.reserved
    from public.shopping_cart_items as ci
    join public.products as p on p.id = ci.product_id and p.business_id = ci.business_id
    join public.product_inventory as inv on inv.product_id = p.id and inv.business_id = p.business_id
    where ci.cart_id = v_cart.id
      and (p.category_id is null or exists (
        select 1 from public.product_categories as cat
        where cat.id = p.category_id and cat.business_id = p.business_id and cat.is_active
      ))
    order by ci.product_id
    for update of ci, p, inv
  loop
    v_processed_item_count := v_processed_item_count + 1;
    if not v_item.is_available then
      raise exception 'A product in this cart is no longer available';
    end if;
    if v_item.on_hand - v_item.reserved < v_item.quantity then
      raise exception 'A product in this cart does not have enough stock';
    end if;
    v_subtotal := v_subtotal + (v_item.price_kobo * v_item.quantity);
    update public.product_inventory as inv
    set reserved = inv.reserved + v_item.quantity
    where inv.product_id = v_item.product_id;
  end loop;
  if v_processed_item_count <> v_cart_item_count then
    raise exception 'A product in this cart is no longer available';
  end if;

  v_service_fee := pg_catalog.round(v_subtotal * 0.025)::bigint;
  insert into public.orders (
    id, customer_id, business_id, campus_id, delivery_address_id, delivery_address_snapshot,
    customer_note, status, payment_status, subtotal_kobo, delivery_fee_kobo, service_fee_kobo
  ) values (
    v_order_id, v_user_id, v_business.id, v_business.campus_id, v_address.id,
    pg_catalog.jsonb_build_object(
      'label', v_address.label,
      'address_line1', v_address.address_line1,
      'address_line2', v_address.address_line2,
      'delivery_instructions', v_address.delivery_instructions,
      'campus_id', v_address.campus_id
    ),
    p_customer_note, 'awaiting_payment', 'pending', v_subtotal,
    v_business.delivery_fee_kobo, v_service_fee
  );

  insert into public.order_items (
    order_id, business_id, product_id, product_name, sku_snapshot,
    image_path_snapshot, quantity, unit_price_kobo
  )
  select v_order_id, ci.business_id, p.id, p.name, p.sku, p.image_path, ci.quantity, p.price_kobo
  from public.shopping_cart_items as ci
  join public.products as p on p.id = ci.product_id and p.business_id = ci.business_id
  where ci.cart_id = v_cart.id;

  delete from public.shopping_cart_items as ci where ci.cart_id = v_cart.id;
  return v_order_id;
end;
$$;
revoke all on function public.create_order_from_cart(uuid, uuid, text) from public, anon;
grant execute on function public.create_order_from_cart(uuid, uuid, text) to authenticated;

create or replace function public.cancel_pending_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_current_user_active()
    or not private.has_approved_role('customer'::public.univery_role) then
    raise exception 'Active customer access required' using errcode = '42501';
  end if;
  update public.orders
  set status = 'cancelled'
  where id = p_order_id
    and customer_id = (select auth.uid())
    and status = 'awaiting_payment'
    and payment_status in ('pending', 'failed');
  if not found then
    raise exception 'Only your unpaid pending order can be cancelled';
  end if;
end;
$$;
revoke all on function public.cancel_pending_order(uuid) from public, anon;
grant execute on function public.cancel_pending_order(uuid) to authenticated;

create or replace function public.expire_unpaid_orders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_expired integer := 0;
begin
  for v_order_id in
    select o.id
    from public.orders as o
    where o.status = 'awaiting_payment'
      and o.payment_status in ('pending', 'failed')
      and o.payment_expires_at <= pg_catalog.statement_timestamp()
    order by o.payment_expires_at
    for update skip locked
  loop
    update public.orders
    set status = 'cancelled',
        payment_status = case when payment_status = 'pending' then 'failed' else payment_status end
    where id = v_order_id;
    v_expired := v_expired + 1;
  end loop;
  return v_expired;
end;
$$;
revoke all on function public.expire_unpaid_orders() from public, anon, authenticated;
grant execute on function public.expire_unpaid_orders() to service_role;

create or replace function public.merchant_advance_order(p_order_id uuid, p_next_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not private.is_current_user_active()
    or not private.has_approved_role('merchant'::public.univery_role) then
    raise exception 'Approved merchant access required' using errcode = '42501';
  end if;

  select o.status into v_status
  from public.orders as o
  join public.merchant_businesses as b on b.id = o.business_id
  where o.id = p_order_id
    and b.owner_id = (select auth.uid())
    and b.status = 'approved'
  for update of o;
  if not found then
    raise exception 'Order not found for your approved business';
  end if;
  if not (
    (v_status = 'placed' and p_next_status = 'merchant_accepted')
    or (v_status = 'merchant_accepted' and p_next_status = 'preparing')
    or (v_status = 'preparing' and p_next_status = 'ready_for_pickup')
  ) then
    raise exception 'That merchant order transition is not allowed';
  end if;
  update public.orders set status = p_next_status where id = p_order_id;
end;
$$;
revoke all on function public.merchant_advance_order(uuid, text) from public, anon;
grant execute on function public.merchant_advance_order(uuid, text) to authenticated;

revoke all on table public.merchant_businesses, public.product_categories, public.products,
  public.product_inventory, public.customer_addresses, public.shopping_carts,
  public.shopping_cart_items, public.orders, public.order_items, public.order_events
  from public, anon, authenticated;
revoke all on sequence public.order_events_id_seq from public, anon, authenticated;

alter table public.merchant_businesses enable row level security;
alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.product_inventory enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.shopping_carts enable row level security;
alter table public.shopping_cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;

create policy merchant_businesses_public_read on public.merchant_businesses
for select to anon, authenticated using (status = 'approved' and is_open);
create policy merchant_businesses_owner_read on public.merchant_businesses
for select to authenticated using (
  owner_id = (select auth.uid())
  and (select private.is_current_user_active())
  and (select private.has_approved_role('merchant'::public.univery_role))
);
create policy merchant_businesses_admin_read on public.merchant_businesses
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('admin'::public.univery_role))
);
create policy merchant_businesses_owner_create on public.merchant_businesses
for insert to authenticated with check (
  owner_id = (select auth.uid())
  and status = 'pending_review'
  and is_open = false
  and (select private.is_current_user_active())
  and (select private.has_approved_role('merchant'::public.univery_role))
);
create policy merchant_businesses_owner_update on public.merchant_businesses
for update to authenticated
using (
  owner_id = (select auth.uid())
  and status in ('pending_review', 'rejected', 'approved')
  and (select private.is_current_user_active())
  and (select private.has_approved_role('merchant'::public.univery_role))
)
with check (
  owner_id = (select auth.uid())
  and status in ('pending_review', 'rejected', 'approved')
  and (status = 'approved' or is_open = false)
  and (select private.is_current_user_active())
  and (select private.has_approved_role('merchant'::public.univery_role))
);

create policy product_categories_public_read on public.product_categories
for select to anon, authenticated using (
  is_active and exists (
    select 1 from public.merchant_businesses as b
    where b.id = product_categories.business_id and b.status = 'approved' and b.is_open
  )
);
create policy product_categories_owner_read on public.product_categories
for select to authenticated using ((select private.is_current_user_active()) and exists (
  select 1 from public.merchant_businesses as b
  where b.id = product_categories.business_id and b.owner_id = (select auth.uid())
    and (select private.has_approved_role('merchant'::public.univery_role))
));
create policy product_categories_admin_read on public.product_categories
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('admin'::public.univery_role))
);
create policy product_categories_owner_create on public.product_categories
for insert to authenticated with check ((select private.is_current_user_active()) and exists (
  select 1 from public.merchant_businesses as b
  where b.id = product_categories.business_id and b.owner_id = (select auth.uid())
    and b.status = 'approved'
    and (select private.has_approved_role('merchant'::public.univery_role))
));
create policy product_categories_owner_update on public.product_categories
for update to authenticated
using ((select private.is_current_user_active()) and exists (
  select 1 from public.merchant_businesses as b
  where b.id = product_categories.business_id and b.owner_id = (select auth.uid()) and b.status = 'approved'
    and (select private.has_approved_role('merchant'::public.univery_role))
))
with check ((select private.is_current_user_active()) and exists (
  select 1 from public.merchant_businesses as b
  where b.id = product_categories.business_id and b.owner_id = (select auth.uid()) and b.status = 'approved'
    and (select private.has_approved_role('merchant'::public.univery_role))
));

create policy products_public_read on public.products
for select to anon, authenticated using (
  is_available and exists (
    select 1 from public.merchant_businesses as b
    where b.id = products.business_id and b.status = 'approved' and b.is_open
  )
  and (category_id is null or exists (
    select 1 from public.product_categories as cat
    where cat.id = products.category_id
      and cat.business_id = products.business_id
      and cat.is_active
  ))
);
create policy products_owner_read on public.products
for select to authenticated using ((select private.is_current_user_active()) and exists (
  select 1 from public.merchant_businesses as b
  where b.id = products.business_id and b.owner_id = (select auth.uid())
    and (select private.has_approved_role('merchant'::public.univery_role))
));
create policy products_admin_read on public.products
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('admin'::public.univery_role))
);
create policy products_owner_create on public.products
for insert to authenticated with check (
  not is_available
  and (select private.is_current_user_active())
  and exists (
  select 1 from public.merchant_businesses as b
  where b.id = products.business_id and b.owner_id = (select auth.uid())
    and b.status = 'approved'
    and (select private.has_approved_role('merchant'::public.univery_role))
  )
  and (category_id is null or exists (
    select 1 from public.product_categories as cat
    where cat.id = products.category_id
      and cat.business_id = products.business_id
      and cat.is_active
  ))
);
create policy products_owner_update on public.products
for update to authenticated
using ((select private.is_current_user_active()) and exists (
  select 1 from public.merchant_businesses as b
  where b.id = products.business_id and b.owner_id = (select auth.uid()) and b.status = 'approved'
    and (select private.has_approved_role('merchant'::public.univery_role))
))
with check (
  (select private.is_current_user_active())
  and (not is_available or exists (
    select 1 from public.product_inventory as inv
    where inv.product_id = products.id
      and inv.business_id = products.business_id
      and inv.on_hand > inv.reserved
  ))
  and exists (
  select 1 from public.merchant_businesses as b
  where b.id = products.business_id and b.owner_id = (select auth.uid()) and b.status = 'approved'
    and (select private.has_approved_role('merchant'::public.univery_role))
  )
  and (category_id is null or exists (
    select 1 from public.product_categories as cat
    where cat.id = products.category_id
      and cat.business_id = products.business_id
      and cat.is_active
  ))
);

create policy product_inventory_owner_read on public.product_inventory
for select to authenticated using ((select private.is_current_user_active()) and exists (
  select 1 from public.merchant_businesses as b
  where b.id = product_inventory.business_id and b.owner_id = (select auth.uid())
    and (select private.has_approved_role('merchant'::public.univery_role))
));
create policy product_inventory_admin_read on public.product_inventory
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('admin'::public.univery_role))
);
create policy product_inventory_owner_update on public.product_inventory
for update to authenticated
using ((select private.is_current_user_active()) and exists (
  select 1 from public.merchant_businesses as b
  where b.id = product_inventory.business_id and b.owner_id = (select auth.uid())
    and b.status = 'approved'
    and (select private.has_approved_role('merchant'::public.univery_role))
))
with check ((select private.is_current_user_active()) and exists (
  select 1 from public.merchant_businesses as b
  where b.id = product_inventory.business_id and b.owner_id = (select auth.uid()) and b.status = 'approved'
    and (select private.has_approved_role('merchant'::public.univery_role))
));

create policy customer_addresses_owner_all on public.customer_addresses
for all to authenticated
using (
  customer_id = (select auth.uid())
  and (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
)
with check (
  customer_id = (select auth.uid())
  and (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
);

create policy shopping_carts_owner_read on public.shopping_carts
for select to authenticated using (
  customer_id = (select auth.uid())
  and (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
);
create policy shopping_carts_owner_create on public.shopping_carts
for insert to authenticated with check (
  customer_id = (select auth.uid()) and exists (
    select 1 from public.merchant_businesses as b
    where b.id = shopping_carts.business_id and b.status = 'approved'
  )
  and (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
);
create policy shopping_carts_owner_delete on public.shopping_carts
for delete to authenticated using (
  customer_id = (select auth.uid())
  and (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
);

create policy shopping_cart_items_owner_read on public.shopping_cart_items
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
  and exists (
  select 1 from public.shopping_carts as c
  where c.id = shopping_cart_items.cart_id and c.customer_id = (select auth.uid())
));
create policy shopping_cart_items_owner_create on public.shopping_cart_items
for insert to authenticated with check (
  (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
  and
  exists (
    select 1 from public.shopping_carts as c
    where c.id = shopping_cart_items.cart_id
      and c.business_id = shopping_cart_items.business_id
      and c.customer_id = (select auth.uid())
  )
  and exists (
    select 1 from public.products as p
    join public.merchant_businesses as b on b.id = p.business_id
    where p.id = shopping_cart_items.product_id
      and p.business_id = shopping_cart_items.business_id
      and p.is_available and b.status = 'approved' and b.is_open
      and (p.category_id is null or exists (
        select 1 from public.product_categories as cat
        where cat.id = p.category_id and cat.business_id = p.business_id and cat.is_active
      ))
  )
);
create policy shopping_cart_items_owner_update on public.shopping_cart_items
for update to authenticated
using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
  and exists (
  select 1 from public.shopping_carts as c
  where c.id = shopping_cart_items.cart_id and c.customer_id = (select auth.uid())
))
with check (
  (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
  and exists (
  select 1 from public.shopping_carts as c
  where c.id = shopping_cart_items.cart_id
    and c.business_id = shopping_cart_items.business_id
    and c.customer_id = (select auth.uid())
));
create policy shopping_cart_items_owner_delete on public.shopping_cart_items
for delete to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
  and exists (
  select 1 from public.shopping_carts as c
  where c.id = shopping_cart_items.cart_id and c.customer_id = (select auth.uid())
));

create policy orders_customer_read on public.orders
for select to authenticated using (
  customer_id = (select auth.uid())
  and (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
);
create policy orders_merchant_read on public.orders
for select to authenticated using (
  payment_status in ('paid', 'refunded')
  and (select private.is_current_user_active())
  and exists (
    select 1 from public.merchant_businesses as b
    where b.id = orders.business_id and b.owner_id = (select auth.uid())
      and (select private.has_approved_role('merchant'::public.univery_role))
  )
);
create policy orders_admin_read on public.orders
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('admin'::public.univery_role))
);

create policy order_items_customer_read on public.order_items
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
  and exists (
  select 1 from public.orders as o
  where o.id = order_items.order_id and o.customer_id = (select auth.uid())
));
create policy order_items_merchant_read on public.order_items
for select to authenticated using ((select private.is_current_user_active()) and exists (
  select 1 from public.orders as o
  join public.merchant_businesses as b on b.id = o.business_id
  where o.id = order_items.order_id and o.payment_status in ('paid', 'refunded')
    and b.owner_id = (select auth.uid())
    and (select private.has_approved_role('merchant'::public.univery_role))
));
create policy order_items_admin_read on public.order_items
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('admin'::public.univery_role))
);

create policy order_events_customer_read on public.order_events
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('customer'::public.univery_role))
  and exists (
  select 1 from public.orders as o
  where o.id = order_events.order_id and o.customer_id = (select auth.uid())
));
create policy order_events_merchant_read on public.order_events
for select to authenticated using ((select private.is_current_user_active()) and exists (
  select 1 from public.orders as o
  join public.merchant_businesses as b on b.id = o.business_id
  where o.id = order_events.order_id and o.payment_status in ('paid', 'refunded')
    and b.owner_id = (select auth.uid())
    and (select private.has_approved_role('merchant'::public.univery_role))
));
create policy order_events_admin_read on public.order_events
for select to authenticated using (
  (select private.is_current_user_active())
  and (select private.has_approved_role('admin'::public.univery_role))
);

grant select (id, name, slug, description, business_type, university_id, campus_id,
  public_address, logo_path, cover_path, delivery_fee_kobo, status, is_open, created_at, updated_at)
  on public.merchant_businesses to anon, authenticated;
grant insert (owner_id, university_id, campus_id, name, slug, description, business_type,
  public_address, logo_path, cover_path, delivery_fee_kobo)
  on public.merchant_businesses to authenticated;
grant update (university_id, campus_id, name, slug, description, business_type,
  public_address, logo_path, cover_path, delivery_fee_kobo, is_open)
  on public.merchant_businesses to authenticated;

grant select on public.product_categories to anon, authenticated;
grant insert (business_id, name, slug, sort_order) on public.product_categories to authenticated;
grant update (name, slug, is_active, sort_order) on public.product_categories to authenticated;

grant select (id, business_id, category_id, name, slug, description, price_kobo,
  sku, image_path, is_available, created_at, updated_at) on public.products to anon, authenticated;
grant insert (business_id, category_id, name, slug, description, price_kobo, sku, image_path, is_available)
  on public.products to authenticated;
grant update (category_id, name, slug, description, price_kobo, sku, image_path, is_available)
  on public.products to authenticated;

grant select, insert (customer_id, campus_id, label, address_line1, address_line2, delivery_instructions, is_default),
  update (campus_id, label, address_line1, address_line2, delivery_instructions, is_default), delete
  on public.customer_addresses to authenticated;
grant select on public.product_inventory to authenticated;
grant update (on_hand) on public.product_inventory to authenticated;
grant select on public.shopping_carts to authenticated;
grant insert (customer_id, business_id) on public.shopping_carts to authenticated;
grant delete on public.shopping_carts to authenticated;
grant select on public.shopping_cart_items to authenticated;
grant insert (cart_id, business_id, product_id, quantity, note) on public.shopping_cart_items to authenticated;
grant update (quantity, note) on public.shopping_cart_items to authenticated;
grant delete on public.shopping_cart_items to authenticated;
grant select on public.orders, public.order_items, public.order_events to authenticated;
grant all on public.merchant_businesses, public.product_categories, public.products,
  public.product_inventory, public.customer_addresses, public.shopping_carts,
  public.shopping_cart_items, public.orders, public.order_items, public.order_events to service_role;
grant usage, select on sequence public.order_events_id_seq to service_role;
