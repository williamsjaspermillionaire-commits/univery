drop policy merchant_businesses_owner_update on public.merchant_businesses;

create or replace function public.merchant_update_store_profile(
  p_business_id uuid,
  p_name text,
  p_business_type text,
  p_public_address text,
  p_description text,
  p_delivery_fee_kobo bigint
)
returns void
language plpgsql security definer set search_path to ''
as $function$
declare v_before public.merchant_businesses%rowtype;
begin
  if not private.is_current_user_active() or not private.has_approved_role('merchant'::public.univery_role) then
    raise exception 'Approved merchant access required' using errcode='42501';
  end if;
  if p_business_id is null then raise exception 'Store is required'; end if;
  if p_name is null or pg_catalog.length(pg_catalog.btrim(p_name))<2 or pg_catalog.length(pg_catalog.btrim(p_name))>160 then raise exception 'Store name must be 2–160 characters'; end if;
  if p_business_type not in ('food','grocery','drinks','services','other') then raise exception 'Invalid store type'; end if;
  if p_public_address is not null and pg_catalog.length(p_public_address)>500 then raise exception 'Address is too long'; end if;
  if p_description is not null and pg_catalog.length(p_description)>2000 then raise exception 'Description is too long'; end if;
  if p_delivery_fee_kobo is null or p_delivery_fee_kobo<0 or p_delivery_fee_kobo>1000000000000 then raise exception 'Invalid delivery fee'; end if;
  select * into v_before from public.merchant_businesses
  where id=p_business_id and owner_id=(select auth.uid()) and status in ('pending_review','rejected','approved')
  for update;
  if not found then raise exception 'Store not found or not editable'; end if;
  update public.merchant_businesses set name=pg_catalog.btrim(p_name),business_type=p_business_type,
    public_address=nullif(pg_catalog.btrim(p_public_address),''),
    description=nullif(pg_catalog.btrim(p_description),''),
    delivery_fee_kobo=p_delivery_fee_kobo,updated_at=pg_catalog.statement_timestamp()
  where id=p_business_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),'merchant.store_profile_updated','merchant_businesses',p_business_id::text,
    jsonb_build_object('name',v_before.name,'business_type',v_before.business_type,'public_address',v_before.public_address,'description',v_before.description,'delivery_fee_kobo',v_before.delivery_fee_kobo),
    jsonb_build_object('name',pg_catalog.btrim(p_name),'business_type',p_business_type,'public_address',nullif(pg_catalog.btrim(p_public_address),''),'description',nullif(pg_catalog.btrim(p_description),''),'delivery_fee_kobo',p_delivery_fee_kobo));
end;$function$;

revoke all on function public.merchant_update_store_profile(uuid,text,text,text,text,bigint) from public,anon;
grant execute on function public.merchant_update_store_profile(uuid,text,text,text,text,bigint) to authenticated;
