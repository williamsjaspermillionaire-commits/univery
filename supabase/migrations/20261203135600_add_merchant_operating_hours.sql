alter table public.merchant_businesses
  add column if not exists operating_hours jsonb;

notify pgrst, 'reload schema';
