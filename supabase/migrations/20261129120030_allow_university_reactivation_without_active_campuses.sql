create or replace function public.admin_set_university_active(p_university_id uuid,p_is_active boolean)
returns void language plpgsql security definer set search_path to ''
as $function$
declare v_before boolean;
begin
  if not private.has_admin_permission('universities') then raise exception 'University management permission required' using errcode='42501'; end if;
  if p_university_id is null or p_is_active is null then raise exception 'University and active state required'; end if;
  select is_active into v_before from public.universities where id=p_university_id for update;
  if not found then raise exception 'University not found'; end if;
  if v_before=p_is_active then return; end if;
  update public.universities set is_active=p_is_active,updated_at=pg_catalog.statement_timestamp() where id=p_university_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_state,after_state)
  values((select auth.uid()),case when p_is_active then 'university.activated' else 'university.deactivated' end,'universities',p_university_id::text,jsonb_build_object('is_active',v_before),jsonb_build_object('is_active',p_is_active));
end;$function$;
