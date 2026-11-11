alter table public.role_offsets add column start_offset_min int not null default 0 check (start_offset_min between -300 and 240);

create or replace view public.v_effective_offsets with (security_invoker = true) as
select v.tenant_id, v.location_id, v.id as config_version_id, v.effective_from, r.id as role_id, a.id as area_id,
       coalesce(oa.end_offset_min, od.end_offset_min, 0) as end_offset_min,
       coalesce(oa.start_offset_min, od.start_offset_min, 0) as start_offset_min
from public.location_config_versions v
join public.roles r on r.location_id = v.location_id and r.tenant_id = v.tenant_id
join public.operational_areas a on a.tenant_id = r.tenant_id and a.location_id = r.location_id and a.department_id = r.department_id
left join public.role_offsets od on od.config_version_id = v.id and od.role_id = r.id and od.area_id is null
left join public.role_offsets oa on oa.config_version_id = v.id and oa.role_id = r.id and oa.area_id = a.id;

create table public.department_day_closures (
  tenant_id uuid not null,
  location_id uuid not null,
  config_version_id uuid not null,
  department_id uuid not null,
  weekday smallint not null check (weekday between 1 and 7),
  primary key (config_version_id, department_id, weekday),
  foreign key (tenant_id, location_id, config_version_id) references public.location_config_versions (tenant_id, location_id, id) on delete cascade,
  foreign key (department_id) references public.departments (id) on delete cascade
);

create table public.department_day_slots (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  location_id uuid not null,
  config_version_id uuid not null,
  department_id uuid not null,
  weekday smallint not null check (weekday between 1 and 7),
  start_time time not null,
  headcount smallint not null default 1 check (headcount between 1 and 50),
  role_id uuid,
  foreign key (tenant_id, location_id, config_version_id) references public.location_config_versions (tenant_id, location_id, id) on delete cascade,
  foreign key (department_id) references public.departments (id) on delete cascade,
  foreign key (tenant_id, location_id, role_id) references public.roles (tenant_id, location_id, id) on delete cascade
);
create index department_day_slots_idx on public.department_day_slots (config_version_id, department_id, weekday);

grant select, insert, update, delete on public.department_day_closures, public.department_day_slots to authenticated;
grant all on public.department_day_closures, public.department_day_slots to service_role;

alter table public.department_day_closures enable row level security;
alter table public.department_day_slots enable row level security;
create policy department_day_closures_read on public.department_day_closures for select to authenticated using (public.is_tenant_member(tenant_id));
create policy department_day_closures_manage on public.department_day_closures for all to authenticated using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id));
create policy department_day_slots_read on public.department_day_slots for select to authenticated using (public.is_tenant_member(tenant_id));
create policy department_day_slots_manage on public.department_day_slots for all to authenticated using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id));