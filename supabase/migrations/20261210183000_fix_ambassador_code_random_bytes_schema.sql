-- Qualify pgcrypto's random-byte generator because this SECURITY DEFINER
-- function deliberately runs with an empty search_path.
create or replace function public.get_or_create_ambassador_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text;
  v_name text;
begin
  if v_uid is null or not private.is_current_user_active()
     or not private.has_approved_role('influencer'::public.univery_role) then
    raise exception 'Approved ambassador access required' using errcode='42501';
  end if;

  select code into v_code
  from public.ambassador_referral_codes
  where user_id=v_uid;
  if v_code is not null then
    return v_code;
  end if;

  select upper(regexp_replace(coalesce(full_name,'AMBASSADOR'),'[^A-Za-z0-9]','','g'))
  into v_name
  from public.profiles
  where id=v_uid;
  v_name := left(coalesce(nullif(v_name,''),'AMBASSADOR'),8);

  loop
    v_code := v_name || upper(substr(encode(extensions.gen_random_bytes(4),'hex'),1,6));
    exit when not exists(
      select 1 from public.ambassador_referral_codes where code=v_code
    );
  end loop;

  insert into public.ambassador_referral_codes(user_id,code)
  values(v_uid,v_code)
  on conflict(user_id) do nothing;

  select code into v_code
  from public.ambassador_referral_codes
  where user_id=v_uid;
  return v_code;
end;
$$;

revoke all on function public.get_or_create_ambassador_code() from public, anon;
grant execute on function public.get_or_create_ambassador_code() to authenticated;
