do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='rider_dispatch_offers') then
  alter publication supabase_realtime add table public.rider_dispatch_offers;
 end if;
end $$;