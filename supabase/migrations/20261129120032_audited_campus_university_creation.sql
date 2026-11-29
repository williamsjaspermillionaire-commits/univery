drop policy campuses_admin_insert on public.campuses;
drop policy universities_admin_insert on public.universities;

create or replace function public.admin_create_campus(
  p_university_id uuid,p_name text,p_slug text,p_campus_type text,p_timezone text
)
returns uuid language plpgsql security definer set search_path to ''
as $function$
declare v_id uuid;v_name text:=pg_catalog.btrim(coalesce(p_name,''));v_slug text:=pg_catalog.lower(pg_catalog.btrim(coalesce(p_slug,'')));v_timezone text:=pg_catalog.btrim(coalesce(p_timezone,''));
begin
  if not private.has_admin_permission('campuses') then raise exception 'Campus management permission required' using errcode='42501'; end if;
  if p_university_id is null or v_name not between ' ' and ' ' then null; end if;
  if pg_catalog.length(v_name) not between 2 and 120 then raise exception 'Campus name must be 2–120 characters'; end if;
  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Campus slug is invalid'; end if;
  if p_campus_type not in ('main','satellite','city','teaching_hospital','postgraduate','other') then raise exception 'Campus type is invalid'; end if;
  if v_timezone='' or not exists(select 1 from pg_catalog.pg_timezone_names where name=v_timezone) then raise exception 'Timezone is invalid'; end if;
  if not exists(select 1 from public.universities u where u.id=p_university_id and u.is_active) then raise exception 'Choose an active university'; end if;
  insert into public.campuses(university_id,name,slug,campus_type,timezone,is_active)
  values(p_university_id,v_name,v_slug,p_campus_type,v_timezone,true) returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,after_state)
  values((select auth.uid()),'campus.created','campuses',v_id::text,jsonb_build_object('university_id',p_university_id,'name',v_name,'slug',v_slug,'campus_type',p_campus_type,'timezone',v_timezone));
  return v_id;
end;$function$;

create or replace function public.admin_create_university(
  p_name text,p_slug text,p_country_code text default 'NG',p_state text default null,p_city text default null
)
returns uuid language plpgsql security definer set search_path to ''
as $function$
declare v_id uuid;v_name text:=pg_catalog.btrim(coalesce(p_name,''));v_slug text:=pg_catalog.lower(pg_catalog.btrim(coalesce(p_slug,'')));v_country text:=pg_catalog.upper(pg_catalog.btrim(coalesce(p_country_code,'NG')));
begin
  if not private.has_admin_permission('universities') then raise exception 'University management permission required' using errcode='42501'; end if;
  if pg_catalog.length(v_name) not between 2 and 160 then raise exception 'University name must be 2–160 characters'; end if;
  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'University slug is invalid'; end if;
  if v_country<>'NG' then raise exception 'Only Nigerian universities are currently supported'; end if;
  insert into public.universities(name,slug,country_code,state,city,is_active)
  values(v_name,v_slug,v_country,nullif(pg_catalog.btrim(coalesce(p_state,'')),''),nullif(pg_catalog.btrim(coalesce(p_city,'')),''),true)
  returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,after_state)
  values((select auth.uid()),'university.created','universities',v_id::text,jsonb_build_object('name',v_name,'slug',v_slug,'country_code',v_country,'state',p_state,'city',p_city));
  return v_id;
end;$function$;

revoke all on function public.admin_create_campus(uuid,text,text,text,text) from public,anon;
grant execute on function public.admin_create_campus(uuid,text,text,text,text) to authenticated;
revoke all on function public.admin_create_university(text,text,text,text,text) from public,anon;
grant execute on function public.admin_create_university(text,text,text,text,text) to authenticated;
