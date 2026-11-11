
drop policy shift_changes_lead_read on public.shift_changes;

create or replace function public.team_shift_changes(p_tenant uuid, p_work_group uuid, p_week_start date)
returns table (id bigint, shift_id uuid, action text, before_row jsonb, after_row jsonb, changed_by uuid, changed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_tenant_manager(p_tenant) or public.is_group_lead(p_tenant, p_work_group)) then
    raise exception 'Accesso negato' using errcode = 'insufficient_privilege';
  end if;
  return query select c.id, c.shift_id, c.action, c.before_row, c.after_row, c.changed_by, c.changed_at
    from public.shift_changes c
    where c.tenant_id = p_tenant and c.work_group_id = p_work_group and c.week_start = p_week_start
    order by c.changed_at;
end $$;
revoke execute on function public.team_shift_changes(uuid, uuid, date) from public, anon;
grant execute on function public.team_shift_changes(uuid, uuid, date) to authenticated;
