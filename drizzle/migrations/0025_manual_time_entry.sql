create or replace function public.manual_time_entry(p_employee uuid, p_location uuid, p_in timestamptz, p_out timestamptz, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_tenant uuid; v_id uuid;
begin
  select tenant_id into v_tenant from employees where id = p_employee;
  if v_tenant is null or not public.is_tenant_manager(v_tenant) then raise exception 'Solo titolari e manager possono registrare presenze manuali'; end if;
  if not exists (select 1 from locations where id = p_location and tenant_id = v_tenant) then raise exception 'Sede non valida'; end if;
  if p_out is not null and p_out <= p_in then raise exception 'L''uscita deve essere dopo l''entrata'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Indica il motivo della registrazione manuale'; end if;
  insert into time_entries(tenant_id, location_id, employee_id, clock_in, clock_out, in_method, out_method, note, edited_by)
  values (v_tenant, p_location, p_employee, p_in, p_out, 'manual', case when p_out is null then null else 'manual' end, p_note, auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.manual_time_entry(uuid, uuid, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.manual_time_entry(uuid, uuid, timestamptz, timestamptz, text) to authenticated;