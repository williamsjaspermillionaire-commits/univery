-- The current UNIVERY catalog is entirely seeded QA data.
-- Mark every existing shop and product as test data, including any rows
-- that did not carry the original text markers. New merchant listings remain
-- real by default because the is_test columns default to false and are guarded
-- by the server-managed trigger from the preceding migration.

update public.merchant_businesses
set is_test = true
where is_test = false;

update public.products
set is_test = true
where is_test = false;
