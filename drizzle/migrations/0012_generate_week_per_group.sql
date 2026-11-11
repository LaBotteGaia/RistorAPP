DROP FUNCTION IF EXISTS public.generate_week(uuid, date);
CREATE OR REPLACE FUNCTION public.generate_week(p_location uuid, p_week_start date, p_work_group uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
declare
  v_tenant uuid; d date; ver uuid; s record; n int := 0; i int;
  v_role uuid; v_win uuid; v_area uuid; v_close time; v_off int; st timestamptz; en timestamptz;
begin
  select tenant_id into strict v_tenant from public.locations where id = p_location;
  if date_trunc('week', p_week_start::timestamp)::date <> p_week_start then raise exception 'La settimana deve iniziare di lunedì'; end if;
  delete from public.shifts sh where sh.location_id = p_location and sh.status = 'draft'
    and sh.service_date between p_week_start and p_week_start + 6
    and (p_work_group is null or public.role_work_group(sh.tenant_id, sh.role_id) = p_work_group)
    and not exists (select 1 from public.schedule_weeks sw where sw.tenant_id = sh.tenant_id and sw.week_start = p_week_start
      and sw.work_group_id = public.role_work_group(sh.tenant_id, sh.role_id) and sw.status = 'confirmed');
  for k in 0..6 loop
    d := p_week_start + k;
    ver := public.effective_config_version(p_location, d);
    continue when ver is null;
    for s in select sl.*, dp.work_group_id from public.department_day_slots sl join public.departments dp on dp.id = sl.department_id
      where sl.config_version_id = ver and sl.weekday = k + 1
        and (p_work_group is null or dp.work_group_id = p_work_group)
        and not exists (select 1 from public.department_day_closures c where c.config_version_id = ver and c.department_id = sl.department_id and c.weekday = k + 1)
        and not exists (select 1 from public.schedule_weeks sw where sw.tenant_id = v_tenant and sw.work_group_id = dp.work_group_id and sw.week_start = p_week_start and sw.status = 'confirmed')
    loop
      v_role := coalesce(s.role_id, (select r.id from public.roles r where r.department_id = s.department_id and r.archived_at is null order by r.is_critical desc, r.name limit 1));
      v_area := (select a.id from public.operational_areas a where a.department_id = s.department_id order by a.name limit 1);
      v_win := coalesce(s.service_window_id, (select w.id from public.service_windows w where w.location_id = p_location order by w.sort_order limit 1));
      continue when v_role is null or v_area is null or v_win is null;
      select h.close_time into v_close from public.service_window_hours h where h.config_version_id = ver and h.service_window_id = v_win;
      select o.end_offset_min into v_off from public.role_offsets o where o.config_version_id = ver and o.role_id = v_role and o.area_id is null limit 1;
      st := public.service_instant(p_location, d, s.start_time, 0);
      if s.end_time is not null then en := public.service_instant(p_location, d, s.end_time, 0);
      else en := public.service_instant(p_location, d, coalesce(v_close, s.start_time + interval '4 hours'), coalesce(v_off, 0)); end if;
      if en <= st then en := en + interval '1 day'; end if;
      if en - st > interval '16 hours' then en := st + interval '8 hours'; end if;
      for i in 1..greatest(s.headcount, 1) loop
        insert into public.shifts (tenant_id, location_id, service_window_id, area_id, role_id, config_version_id, service_date, starts_at, ends_at, status)
        values (v_tenant, p_location, v_win, v_area, v_role, ver, d, st, en, 'draft');
        n := n + 1;
      end loop;
    end loop;
  end loop;
  return n;
end $$;
GRANT EXECUTE ON FUNCTION public.generate_week(uuid, date, uuid) TO authenticated;