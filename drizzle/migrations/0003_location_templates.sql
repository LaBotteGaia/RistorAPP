create table public.location_templates (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, name)
);
grant select, insert, update, delete on public.location_templates to authenticated;
grant all on public.location_templates to service_role;
alter table public.location_templates enable row level security;
create policy location_templates_read on public.location_templates for select to authenticated using (public.is_tenant_member(tenant_id));
create policy location_templates_manage on public.location_templates for all to authenticated using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id));