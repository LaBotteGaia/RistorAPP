
create extension if not exists btree_gist with schema extensions;

create type public.member_role   as enum ('owner','manager','responsabile','employee');
create type public.location_kind as enum ('pubblico_esercizio','bistrot','agriturismo','pizzeria');
create type public.contract_kind as enum ('tempo_pieno','part_time','chiamata','collaborazione_coordinata','socio_lavoratore','collaboratore_familiare');
create type public.shift_status  as enum ('draft','published','cancelled');
create type public.leave_status  as enum ('proposed','agreed','rejected','cancelled');
create type public.leave_kind    as enum ('ferie','permesso','rol','ex_festivita');
create type public.ledger_kind   as enum ('accrual','usage','carry_over','expiry','adjustment');
create type public.week_status   as enum ('draft','confirmed');
create type public.change_reason as enum ('ferie','permesso','malattia','altro');

-- ===== Gruppo e accessi =====
create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'Europe/Rome',
  day_rollover time not null default '05:00',
  vacation_year_start_month smallint not null default 1 check (vacation_year_start_month between 1 and 12),
  setup_step smallint not null default 1 check (setup_step between 1 and 7),
  created_at timestamptz not null default now()
);

create table public.tenant_members (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null,
  role public.member_role not null,
  primary key (tenant_id, user_id)
);
create index tenant_members_user_idx on public.tenant_members (user_id, tenant_id);

create table public.work_groups (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  code text not null,
  name text not null,
  sort_order smallint not null default 0,
  unique (tenant_id, id),
  unique (tenant_id, code)
);

create table public.member_work_groups (
  tenant_id uuid not null,
  user_id uuid not null,
  work_group_id uuid not null,
  primary key (tenant_id, user_id, work_group_id),
  foreign key (tenant_id, user_id) references public.tenant_members (tenant_id, user_id) on delete cascade,
  foreign key (tenant_id, work_group_id) references public.work_groups (tenant_id, id) on delete cascade
);

-- ===== Locali =====
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  address text,
  kind public.location_kind not null default 'pubblico_esercizio',
  day_rollover time,
  created_at timestamptz not null default now(),
  unique (tenant_id, id)
);

create table public.rollover_periods (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  location_id uuid not null,
  label text not null,
  starts_on date not null,
  ends_on date not null,
  day_rollover time not null,
  period daterange generated always as (daterange(starts_on, ends_on, '[]')) stored,
  check (ends_on >= starts_on),
  foreign key (tenant_id, location_id) references public.locations (tenant_id, id) on delete cascade,
  exclude using gist (location_id with =, period with &&)
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  location_id uuid not null,
  work_group_id uuid not null,
  name text not null,
  unique (tenant_id, location_id, id),
  unique (location_id, work_group_id),
  foreign key (tenant_id, location_id) references public.locations (tenant_id, id) on delete cascade,
  foreign key (tenant_id, work_group_id) references public.work_groups (tenant_id, id)
);
create index departments_work_group_idx on public.departments (tenant_id, work_group_id);

create table public.operational_areas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  location_id uuid not null,
  department_id uuid not null,
  name text not null,
  unique (tenant_id, location_id, id),
  foreign key (tenant_id, location_id, department_id) references public.departments (tenant_id, location_id, id) on delete cascade
);

create table public.service_windows (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  location_id uuid not null,
  code text not null,
  label text not null,
  sort_order smallint not null default 0,
  unique (tenant_id, location_id, id),
  unique (location_id, code),
  foreign key (tenant_id, location_id) references public.locations (tenant_id, id) on delete cascade
);

create table public.service_day_overrides (
  tenant_id uuid not null,
  location_id uuid not null,
  service_window_id uuid not null,
  service_date date not null,
  close_time time not null,
  primary key (service_window_id, service_date),
  foreign key (tenant_id, location_id, service_window_id) references public.service_windows (tenant_id, location_id, id) on delete cascade
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  location_id uuid not null,
  department_id uuid not null,
  code text not null,
  name text not null,
  is_critical boolean not null default false,
  is_heavy boolean not null default false,
  unique (tenant_id, id),
  unique (tenant_id, location_id, id),
  unique (department_id, code),
  foreign key (tenant_id, location_id, department_id) references public.departments (tenant_id, location_id, id) on delete cascade
);

-- ===== Configurazione con data di efficacia =====
create table public.location_config_versions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  location_id uuid not null,
  effective_from date not null,
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (tenant_id, location_id, id),
  unique (location_id, effective_from),
  foreign key (tenant_id, location_id) references public.locations (tenant_id, id) on delete cascade
);

create table public.service_window_hours (
  tenant_id uuid not null,
  location_id uuid not null,
  config_version_id uuid not null,
  service_window_id uuid not null,
  open_time time not null,
  close_time time not null,
  primary key (config_version_id, service_window_id),
  foreign key (tenant_id, location_id, config_version_id) references public.location_config_versions (tenant_id, location_id, id) on delete cascade,
  foreign key (tenant_id, location_id, service_window_id) references public.service_windows (tenant_id, location_id, id) on delete cascade
);

create table public.role_offsets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  location_id uuid not null,
  config_version_id uuid not null,
  role_id uuid not null,
  area_id uuid,
  end_offset_min int not null check (end_offset_min between -240 and 240),
  foreign key (tenant_id, location_id, config_version_id) references public.location_config_versions (tenant_id, location_id, id) on delete cascade,
  foreign key (tenant_id, location_id, role_id) references public.roles (tenant_id, location_id, id) on delete cascade,
  foreign key (tenant_id, location_id, area_id) references public.operational_areas (tenant_id, location_id, id) on delete cascade
);
create unique index role_offsets_default_uq on public.role_offsets (config_version_id, role_id) where area_id is null;
create unique index role_offsets_area_uq on public.role_offsets (config_version_id, role_id, area_id) where area_id is not null;

-- ===== Contratti e collaboratori =====
create table public.contract_profiles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  code text not null,
  name text not null,
  max_daily_minutes int check (max_daily_minutes > 0),
  max_weekly_minutes int check (max_weekly_minutes > 0),
  min_rest_minutes int not null default 660 check (min_rest_minutes >= 0),
  verified_by_consultant boolean not null default false,
  unique (tenant_id, id),
  unique (tenant_id, code)
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid,
  full_name text not null,
  contract_profile_id uuid not null,
  active boolean not null default true,
  unique (tenant_id, id),
  foreign key (tenant_id, contract_profile_id) references public.contract_profiles (tenant_id, id)
);
create index employees_user_idx on public.employees (user_id);

create table public.employee_locations (
  tenant_id uuid not null,
  employee_id uuid not null,
  location_id uuid not null,
  primary key (employee_id, location_id),
  unique (tenant_id, location_id, employee_id),
  foreign key (tenant_id, employee_id) references public.employees (tenant_id, id) on delete cascade,
  foreign key (tenant_id, location_id) references public.locations (tenant_id, id) on delete cascade
);

create table public.employment_contracts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  employee_id uuid not null,
  kind public.contract_kind not null,
  weekly_contract_minutes int check (weekly_contract_minutes >= 0),
  hourly_pay_cents int check (hourly_pay_cents >= 0),
  bypass_hour_limits boolean not null default false,
  valid_period daterange not null,
  check (not bypass_hour_limits or kind = 'collaboratore_familiare'),
  foreign key (tenant_id, employee_id) references public.employees (tenant_id, id) on delete cascade,
  exclude using gist (employee_id with =, valid_period with &&)
);

create table public.employee_roles (
  tenant_id uuid not null,
  employee_id uuid not null,
  role_id uuid not null,
  primary key (employee_id, role_id),
  foreign key (tenant_id, employee_id) references public.employees (tenant_id, id) on delete cascade,
  foreign key (tenant_id, role_id) references public.roles (tenant_id, id) on delete cascade
);
create index employee_roles_role_idx on public.employee_roles (tenant_id, role_id);

create table public.coverage_requirements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  location_id uuid not null,
  service_window_id uuid not null,
  area_id uuid not null,
  role_id uuid not null,
  weekday smallint not null check (weekday between 1 and 7),
  min_headcount smallint not null check (min_headcount >= 0),
  unique (service_window_id, area_id, role_id, weekday),
  foreign key (tenant_id, location_id, service_window_id) references public.service_windows (tenant_id, location_id, id) on delete cascade,
  foreign key (tenant_id, location_id, area_id) references public.operational_areas (tenant_id, location_id, id) on delete cascade,
  foreign key (tenant_id, location_id, role_id) references public.roles (tenant_id, location_id, id) on delete cascade
);

-- ===== Turni =====
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  location_id uuid not null,
  service_window_id uuid not null,
  area_id uuid not null,
  role_id uuid not null,
  employee_id uuid,
  config_version_id uuid,
  service_date date not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  shift_span tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  status public.shift_status not null default 'draft',
  split_group_id uuid,
  version int not null default 1,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  check (ends_at > starts_at and ends_at - starts_at <= interval '16 hours'),
  foreign key (tenant_id, location_id) references public.locations (tenant_id, id),
  foreign key (tenant_id, location_id, service_window_id) references public.service_windows (tenant_id, location_id, id),
  foreign key (tenant_id, location_id, area_id) references public.operational_areas (tenant_id, location_id, id),
  foreign key (tenant_id, location_id, role_id) references public.roles (tenant_id, location_id, id),
  foreign key (tenant_id, location_id, config_version_id) references public.location_config_versions (tenant_id, location_id, id),
  foreign key (tenant_id, location_id, employee_id) references public.employee_locations (tenant_id, location_id, employee_id),
  exclude using gist (employee_id with =, shift_span with &&) where (employee_id is not null and status = 'published')
);
create index shifts_grid_idx on public.shifts (tenant_id, location_id, service_date, service_window_id, area_id);
create index shifts_timeline_idx on public.shifts (tenant_id, employee_id, starts_at) where employee_id is not null;
create index shifts_role_idx on public.shifts (tenant_id, role_id, service_date);

-- ===== Ferie e permessi (centesimi d'ora) =====
create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  employee_id uuid not null,
  kind public.leave_kind not null,
  status public.leave_status not null default 'proposed',
  source text not null default 'manual' check (source in ('manual','engine')),
  start_date date not null,
  end_date date not null,
  starts_at timestamptz,
  ends_at timestamptz,
  debit_centihours int not null check (debit_centihours > 0),
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (end_date >= start_date),
  foreign key (tenant_id, employee_id) references public.employees (tenant_id, id) on delete cascade
);
create index leave_requests_employee_idx on public.leave_requests (tenant_id, employee_id, status);

create table public.leave_ledger (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  employee_id uuid not null,
  leave_kind public.leave_kind not null,
  vacation_year smallint not null,
  kind public.ledger_kind not null,
  amount_centihours int not null check (amount_centihours <> 0),
  leave_request_id uuid references public.leave_requests(id) on delete set null,
  corrects_id bigint references public.leave_ledger(id),
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  check (kind <> 'usage' or amount_centihours < 0),
  foreign key (tenant_id, employee_id) references public.employees (tenant_id, id) on delete cascade
);
create index leave_ledger_balance_idx on public.leave_ledger (tenant_id, employee_id, leave_kind, vacation_year);

-- ===== Settimane confermate e storico =====
create table public.schedule_weeks (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  work_group_id uuid not null,
  week_start date not null check (extract(isodow from week_start) = 1),
  status public.week_status not null default 'draft',
  confirmed_by uuid,
  confirmed_at timestamptz,
  primary key (tenant_id, work_group_id, week_start),
  foreign key (tenant_id, work_group_id) references public.work_groups (tenant_id, id) on delete cascade
);

create table public.shift_changes (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  shift_id uuid not null,
  work_group_id uuid not null,
  week_start date not null,
  action text not null check (action in ('insert','update','delete')),
  reason public.change_reason not null,
  note text,
  leave_movement_id bigint references public.leave_ledger(id),
  before_row jsonb,
  after_row jsonb,
  changed_by uuid,
  changed_at timestamptz not null default now(),
  check ((reason in ('ferie','permesso')) = (leave_movement_id is not null) or leave_movement_id is null)
);
create index shift_changes_week_idx on public.shift_changes (tenant_id, work_group_id, week_start);

-- ===== Grants =====
grant select, insert, update, delete on
  public.tenants, public.tenant_members, public.work_groups, public.member_work_groups,
  public.locations, public.rollover_periods, public.departments, public.operational_areas,
  public.service_windows, public.service_day_overrides, public.roles,
  public.location_config_versions, public.service_window_hours, public.role_offsets,
  public.contract_profiles, public.employees, public.employee_locations, public.employment_contracts,
  public.employee_roles, public.coverage_requirements, public.shifts, public.leave_requests,
  public.leave_ledger, public.schedule_weeks
to authenticated;
grant select on public.shift_changes to authenticated;
grant all on
  public.tenants, public.tenant_members, public.work_groups, public.member_work_groups,
  public.locations, public.rollover_periods, public.departments, public.operational_areas,
  public.service_windows, public.service_day_overrides, public.roles,
  public.location_config_versions, public.service_window_hours, public.role_offsets,
  public.contract_profiles, public.employees, public.employee_locations, public.employment_contracts,
  public.employee_roles, public.coverage_requirements, public.shifts, public.leave_requests,
  public.leave_ledger, public.schedule_weeks, public.shift_changes
to service_role;

-- ===== Helper di accesso =====
create or replace function public.is_tenant_member(p_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tenant_members m where m.tenant_id = p_tenant and m.user_id = (select auth.uid()))
$$;
create or replace function public.is_tenant_manager(p_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tenant_members m where m.tenant_id = p_tenant and m.user_id = (select auth.uid()) and m.role in ('owner','manager'))
$$;
create or replace function public.is_group_lead(p_tenant uuid, p_work_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.member_work_groups mw where mw.tenant_id = p_tenant and mw.work_group_id = p_work_group and mw.user_id = (select auth.uid()))
$$;
create or replace function public.role_work_group(p_tenant uuid, p_role uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select d.work_group_id from public.roles r
  join public.departments d on d.tenant_id = r.tenant_id and d.location_id = r.location_id and d.id = r.department_id
  where r.tenant_id = p_tenant and r.id = p_role
$$;
create or replace function public.can_lead_role(p_tenant uuid, p_role uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_group_lead(p_tenant, public.role_work_group(p_tenant, p_role))
$$;

-- ===== Funzioni di dominio =====
create or replace function public.effective_rollover(p_location uuid, p_service_date date)
returns time language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select rp.day_rollover from public.rollover_periods rp where rp.location_id = p_location and rp.period @> p_service_date limit 1),
    l.day_rollover, t.day_rollover)
  from public.locations l join public.tenants t on t.id = l.tenant_id where l.id = p_location
$$;

create or replace function public.effective_config_version(p_location uuid, p_service_date date)
returns uuid language sql stable security definer set search_path = '' as $$
  select v.id from public.location_config_versions v
  where v.location_id = p_location and v.effective_from <= p_service_date
  order by v.effective_from desc limit 1
$$;

create or replace function public.service_instant(p_location uuid, p_service_date date, p_local_time time, p_offset_min int default 0)
returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare tz text; ro time;
begin
  select t.timezone into strict tz from public.locations l join public.tenants t on t.id = l.tenant_id where l.id = p_location;
  ro := public.effective_rollover(p_location, p_service_date);
  return (((p_service_date + case when p_local_time < ro then 1 else 0 end) + p_local_time)::timestamp at time zone tz)
         + make_interval(mins => p_offset_min);
end $$;

-- Creazione gruppo: chi crea diventa owner; gruppi di lavoro di base
create or replace function public.create_tenant(p_name text, p_timezone text default 'Europe/Rome', p_vacation_month smallint default 1)
returns uuid language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  if auth.uid() is null then raise exception 'Accesso richiesto' using errcode = 'insufficient_privilege'; end if;
  insert into public.tenants (name, timezone, vacation_year_start_month) values (p_name, p_timezone, p_vacation_month) returning id into tid;
  insert into public.tenant_members (tenant_id, user_id, role) values (tid, auth.uid(), 'owner');
  insert into public.work_groups (tenant_id, code, name, sort_order) values
    (tid,'sala','Sala',1),(tid,'cucina','Cucina',2),(tid,'pizzeria','Pizzeria',3),(tid,'bar','Bar/Colazioni',4);
  return tid;
end $$;

-- Ogni nuovo locale nasce con una versione di configurazione iniziale
create or replace function public.locations_initial_version()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.location_config_versions (tenant_id, location_id, effective_from, note, created_by)
  values (new.tenant_id, new.id, current_date, 'Configurazione iniziale', auth.uid());
  return new;
end $$;
create trigger locations_initial_version after insert on public.locations
for each row execute function public.locations_initial_version();

-- Ferie: inizio e fine dal giorno operativo
create or replace function public.leave_fill_span()
returns trigger language plpgsql security definer set search_path = '' as $$
declare t public.tenants;
begin
  if (tg_op = 'INSERT' and new.starts_at is null)
     or (tg_op = 'UPDATE' and (new.start_date is distinct from old.start_date or new.end_date is distinct from old.end_date)) then
    select * into strict t from public.tenants where id = new.tenant_id;
    new.starts_at := ((new.start_date + t.day_rollover)::timestamp) at time zone t.timezone;
    new.ends_at   := (((new.end_date + 1) + t.day_rollover)::timestamp) at time zone t.timezone;
  end if;
  if new.ends_at <= new.starts_at then raise exception 'Intervallo non valido' using errcode = 'check_violation'; end if;
  return new;
end $$;
create trigger leave_fill_span before insert or update of start_date, end_date, starts_at, ends_at on public.leave_requests
for each row execute function public.leave_fill_span();

alter table public.leave_requests alter column starts_at set not null, alter column ends_at set not null;
alter table public.leave_requests add column leave_span tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored;
alter table public.leave_requests add constraint leave_agreed_no_overlap exclude using gist (employee_id with =, leave_span with &&) where (status = 'agreed');

create or replace function public.leave_guard_shifts()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'agreed' and exists (
     select 1 from public.shifts s where s.tenant_id = new.tenant_id and s.employee_id = new.employee_id
       and s.status = 'published' and s.shift_span && tstzrange(new.starts_at, new.ends_at, '[)')) then
    raise exception 'Ci sono turni pubblicati in questo periodo: spostali prima di concordare le ferie' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger leave_guard_shifts before insert or update of status, starts_at, ends_at on public.leave_requests
for each row execute function public.leave_guard_shifts();

create or replace function public.shifts_guard_leave()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.employee_id is not null and new.status = 'published' and exists (
     select 1 from public.leave_requests l where l.tenant_id = new.tenant_id and l.employee_id = new.employee_id
       and l.status = 'agreed' and l.leave_span && tstzrange(new.starts_at, new.ends_at, '[)')) then
    raise exception 'Il dipendente ha ferie concordate in questo intervallo' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger shifts_guard_leave before insert or update of employee_id, status, starts_at, ends_at on public.shifts
for each row execute function public.shifts_guard_leave();

-- Ruoli e ambiti
create or replace function public.member_work_groups_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.tenant_members m where m.tenant_id = new.tenant_id and m.user_id = new.user_id and m.role = 'responsabile') then
    raise exception 'Solo un responsabile può avere un gruppo di lavoro assegnato' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger member_work_groups_guard before insert or update on public.member_work_groups
for each row execute function public.member_work_groups_guard();

create or replace function public.tenant_members_role_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'responsabile' and new.role <> 'responsabile' and exists (
     select 1 from public.member_work_groups mw where mw.tenant_id = old.tenant_id and mw.user_id = old.user_id) then
    raise exception 'Rimuovi prima i gruppi di lavoro assegnati a questo responsabile' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger tenant_members_role_guard before update of role on public.tenant_members
for each row execute function public.tenant_members_role_guard();

-- Settimane confermate: blocco, motivo obbligatorio, traccia
create or replace function public.shifts_week_lock()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  wg_old uuid; wk_old date; wg_new uuid; wk_new date;
  locked_old boolean := false; locked_new boolean := false;
  v_reason text := nullif(current_setting('app.change_reason', true), '');
  v_note text := nullif(current_setting('app.change_note', true), '');
  v_mov text := nullif(current_setting('app.leave_movement_id', true), '');
begin
  if tg_op in ('UPDATE','DELETE') then
    wg_old := public.role_work_group(old.tenant_id, old.role_id);
    wk_old := date_trunc('week', old.service_date::timestamp)::date;
    locked_old := exists (select 1 from public.schedule_weeks sw where sw.tenant_id = old.tenant_id and sw.work_group_id = wg_old and sw.week_start = wk_old and sw.status = 'confirmed');
    if locked_old and not (public.is_tenant_manager(old.tenant_id) or public.is_group_lead(old.tenant_id, wg_old)) then
      raise exception 'Settimana confermata: modificabile solo dal manager o dal responsabile del gruppo di lavoro' using errcode = 'check_violation';
    end if;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    wg_new := public.role_work_group(new.tenant_id, new.role_id);
    wk_new := date_trunc('week', new.service_date::timestamp)::date;
    locked_new := exists (select 1 from public.schedule_weeks sw where sw.tenant_id = new.tenant_id and sw.work_group_id = wg_new and sw.week_start = wk_new and sw.status = 'confirmed');
    if locked_new and not (public.is_tenant_manager(new.tenant_id) or public.is_group_lead(new.tenant_id, wg_new)) then
      raise exception 'Settimana confermata: modificabile solo dal manager o dal responsabile del gruppo di lavoro' using errcode = 'check_violation';
    end if;
  end if;
  if locked_old or locked_new then
    if v_reason is null then
      raise exception 'Settimana confermata: indica il motivo della modifica (ferie, permesso, malattia, altro)' using errcode = 'check_violation';
    end if;
    insert into public.shift_changes (tenant_id, shift_id, work_group_id, week_start, action, reason, note, leave_movement_id, before_row, after_row, changed_by)
    values (coalesce(new.tenant_id, old.tenant_id), coalesce(new.id, old.id), coalesce(wg_new, wg_old), coalesce(wk_new, wk_old),
            lower(tg_op), v_reason::public.change_reason, v_note, v_mov::bigint,
            case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end, auth.uid());
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger shifts_week_lock before insert or update or delete on public.shifts
for each row execute function public.shifts_week_lock();

-- Modifica di un turno in settimana confermata, con motivo. Ferie e permesso scalano dal cumulo.
create or replace function public.apply_shift_change(
  p_tenant uuid, p_action text, p_shift_id uuid, p_patch jsonb,
  p_reason public.change_reason, p_note text default null,
  p_employee_id uuid default null, p_debit_centihours int default null, p_vacation_year smallint default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare mov_id bigint; sid uuid;
begin
  if p_reason in ('ferie','permesso') then
    if p_employee_id is null or coalesce(p_debit_centihours, 0) <= 0 then
      raise exception 'Per ferie o permesso servono collaboratore e ore da scalare' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from public.employees e where e.tenant_id = p_tenant and e.id = p_employee_id) and not public.is_tenant_member(p_tenant) then
      raise exception 'Accesso negato' using errcode = 'insufficient_privilege';
    end if;
    mov_id := public._ledger_usage_from_change(p_tenant, p_employee_id, p_reason, p_debit_centihours,
      coalesce(p_vacation_year, extract(year from current_date)::smallint), p_note);
  end if;
  perform set_config('app.change_reason', p_reason::text, true);
  perform set_config('app.change_note', coalesce(p_note, ''), true);
  perform set_config('app.leave_movement_id', coalesce(mov_id::text, ''), true);
  if p_action = 'delete' then
    delete from public.shifts where tenant_id = p_tenant and id = p_shift_id returning id into sid;
  elsif p_action = 'update' then
    update public.shifts s set
      employee_id = case when p_patch ? 'employee_id' then (p_patch->>'employee_id')::uuid else s.employee_id end,
      starts_at = coalesce((p_patch->>'starts_at')::timestamptz, s.starts_at),
      ends_at = coalesce((p_patch->>'ends_at')::timestamptz, s.ends_at),
      status = coalesce((p_patch->>'status')::public.shift_status, s.status),
      version = s.version + 1
    where s.tenant_id = p_tenant and s.id = p_shift_id returning id into sid;
  elsif p_action = 'insert' then
    insert into public.shifts (tenant_id, location_id, service_window_id, area_id, role_id, employee_id, service_date, starts_at, ends_at, status)
    values (p_tenant, (p_patch->>'location_id')::uuid, (p_patch->>'service_window_id')::uuid, (p_patch->>'area_id')::uuid,
            (p_patch->>'role_id')::uuid, (p_patch->>'employee_id')::uuid, (p_patch->>'service_date')::date,
            (p_patch->>'starts_at')::timestamptz, (p_patch->>'ends_at')::timestamptz, coalesce((p_patch->>'status')::public.shift_status, 'published'))
    returning id into sid;
  else
    raise exception 'Azione non valida';
  end if;
  if sid is null then raise exception 'Turno non trovato o non modificabile' using errcode = 'insufficient_privilege'; end if;
  return sid;
end $$;

-- Movimento di consumo: definer perché il responsabile non scrive il libro ferie
create or replace function public._ledger_usage_from_change(p_tenant uuid, p_employee uuid, p_reason public.change_reason, p_centihours int, p_year smallint, p_note text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare mov bigint;
begin
  if not (public.is_tenant_manager(p_tenant) or exists (
    select 1 from public.employee_roles er where er.tenant_id = p_tenant and er.employee_id = p_employee
      and public.can_lead_role(p_tenant, er.role_id))) then
    raise exception 'Accesso negato' using errcode = 'insufficient_privilege';
  end if;
  insert into public.leave_ledger (tenant_id, employee_id, leave_kind, vacation_year, kind, amount_centihours, note, created_by)
  values (p_tenant, p_employee, p_reason::text::public.leave_kind, p_year, 'usage', -abs(p_centihours), p_note, auth.uid())
  returning id into mov;
  return mov;
end $$;

-- Squadra e saldo residuo per il responsabile (nessun dato sensibile)
create or replace function public.team_directory(p_tenant uuid, p_work_group uuid)
returns table (employee_id uuid, full_name text, active boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_tenant_manager(p_tenant) or public.is_group_lead(p_tenant, p_work_group)) then
    raise exception 'Accesso negato' using errcode = 'insufficient_privilege';
  end if;
  return query select distinct e.id, e.full_name, e.active
    from public.employees e
    join public.employee_roles er on er.tenant_id = e.tenant_id and er.employee_id = e.id
    join public.roles r on r.tenant_id = er.tenant_id and r.id = er.role_id
    join public.departments d on d.tenant_id = r.tenant_id and d.location_id = r.location_id and d.id = r.department_id
    where e.tenant_id = p_tenant and d.work_group_id = p_work_group;
end $$;

create or replace function public.team_availability(p_tenant uuid, p_work_group uuid, p_from timestamptz, p_to timestamptz)
returns table (employee_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_tenant_manager(p_tenant) or public.is_group_lead(p_tenant, p_work_group)) then
    raise exception 'Accesso negato' using errcode = 'insufficient_privilege';
  end if;
  return query select l.employee_id, l.starts_at, l.ends_at from public.leave_requests l
    where l.tenant_id = p_tenant and l.status = 'agreed' and l.leave_span && tstzrange(p_from, p_to, '[)')
      and exists (select 1 from public.team_directory(p_tenant, p_work_group) td where td.employee_id = l.employee_id);
end $$;

create or replace function public.team_leave_balance(p_tenant uuid, p_work_group uuid)
returns table (employee_id uuid, full_name text, ferie_residue_centihours int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_tenant_manager(p_tenant) or public.is_group_lead(p_tenant, p_work_group)) then
    raise exception 'Accesso negato' using errcode = 'insufficient_privilege';
  end if;
  return query select td.employee_id, td.full_name,
    coalesce((select sum(ll.amount_centihours) from public.leave_ledger ll
              where ll.tenant_id = p_tenant and ll.employee_id = td.employee_id and ll.leave_kind = 'ferie'), 0)::int
    from public.team_directory(p_tenant, p_work_group) td;
end $$;

-- Viste
create view public.v_effective_offsets with (security_invoker = true) as
select v.tenant_id, v.location_id, v.id as config_version_id, v.effective_from, r.id as role_id, a.id as area_id,
       coalesce(oa.end_offset_min, od.end_offset_min, 0) as end_offset_min
from public.location_config_versions v
join public.roles r on r.location_id = v.location_id and r.tenant_id = v.tenant_id
join public.operational_areas a on a.tenant_id = r.tenant_id and a.location_id = r.location_id and a.department_id = r.department_id
left join public.role_offsets od on od.config_version_id = v.id and od.role_id = r.id and od.area_id is null
left join public.role_offsets oa on oa.config_version_id = v.id and oa.role_id = r.id and oa.area_id = a.id;

create view public.leave_balances with (security_invoker = true) as
select tenant_id, employee_id, leave_kind, vacation_year, sum(amount_centihours)::int as balance_centihours
from public.leave_ledger group by tenant_id, employee_id, leave_kind, vacation_year;

create view public.v_weekly_hours with (security_invoker = true) as
select s.tenant_id, s.employee_id, date_trunc('week', s.service_date::timestamp)::date as week_start,
       (sum(extract(epoch from (s.ends_at - s.starts_at))) / 60)::int as worked_minutes
from public.shifts s where s.employee_id is not null and s.status = 'published' group by 1, 2, 3;

grant select on public.v_effective_offsets, public.leave_balances, public.v_weekly_hours to authenticated;

-- Esecuzione funzioni
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.is_tenant_member(uuid), public.is_tenant_manager(uuid), public.is_group_lead(uuid, uuid),
  public.role_work_group(uuid, uuid), public.can_lead_role(uuid, uuid),
  public.effective_rollover(uuid, date), public.effective_config_version(uuid, date),
  public.service_instant(uuid, date, time, int), public.create_tenant(text, text, smallint),
  public.apply_shift_change(uuid, text, uuid, jsonb, public.change_reason, text, uuid, int, smallint),
  public._ledger_usage_from_change(uuid, uuid, public.change_reason, int, smallint, text),
  public.team_directory(uuid, uuid), public.team_availability(uuid, uuid, timestamptz, timestamptz),
  public.team_leave_balance(uuid, uuid)
to authenticated;

-- ===== RLS =====
alter table public.tenants enable row level security;
create policy tenants_read on public.tenants for select to authenticated using (public.is_tenant_member(id));
create policy tenants_update on public.tenants for update to authenticated using (public.is_tenant_manager(id)) with check (public.is_tenant_manager(id));

alter table public.tenant_members enable row level security;
create policy tenant_members_self_read on public.tenant_members for select to authenticated using (user_id = (select auth.uid()));
create policy tenant_members_manage on public.tenant_members for all to authenticated
  using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id));

alter table public.member_work_groups enable row level security;
create policy member_work_groups_manage on public.member_work_groups for all to authenticated
  using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id));
create policy member_work_groups_self_read on public.member_work_groups for select to authenticated using (user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['work_groups','locations','rollover_periods','departments','operational_areas','service_windows',
    'service_day_overrides','roles','location_config_versions','service_window_hours','role_offsets',
    'contract_profiles','employee_locations','employee_roles','coverage_requirements'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_tenant_member(tenant_id))', t || '_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id))', t || '_manage', t);
  end loop;
end $$;

alter table public.employees enable row level security;
create policy employees_manager_or_self_read on public.employees for select to authenticated
  using (public.is_tenant_manager(tenant_id) or user_id = (select auth.uid()));
create policy employees_manage on public.employees for all to authenticated
  using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id));

alter table public.employment_contracts enable row level security;
create policy employment_contracts_manage on public.employment_contracts for all to authenticated
  using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id));

alter table public.shifts enable row level security;
create policy shifts_manager_all on public.shifts for all to authenticated
  using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id));
create policy shifts_employee_read_own on public.shifts for select to authenticated
  using (status = 'published' and employee_id in (select e.id from public.employees e where e.user_id = (select auth.uid())));
create policy shifts_lead_select on public.shifts for select to authenticated using (public.can_lead_role(tenant_id, role_id));
create policy shifts_lead_insert on public.shifts for insert to authenticated with check (public.can_lead_role(tenant_id, role_id));
create policy shifts_lead_update on public.shifts for update to authenticated
  using (public.can_lead_role(tenant_id, role_id)) with check (public.can_lead_role(tenant_id, role_id));
create policy shifts_lead_delete on public.shifts for delete to authenticated using (public.can_lead_role(tenant_id, role_id));

alter table public.leave_requests enable row level security;
create policy leave_manager_all on public.leave_requests for all to authenticated
  using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id));
create policy leave_employee_read_own on public.leave_requests for select to authenticated
  using (employee_id in (select e.id from public.employees e where e.user_id = (select auth.uid())));
create policy leave_employee_request on public.leave_requests for insert to authenticated
  with check (status = 'proposed' and source = 'manual' and employee_id in (select e.id from public.employees e where e.user_id = (select auth.uid())));

alter table public.leave_ledger enable row level security;
create policy leave_ledger_manage on public.leave_ledger for all to authenticated
  using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id));
create policy leave_ledger_employee_read on public.leave_ledger for select to authenticated
  using (employee_id in (select e.id from public.employees e where e.user_id = (select auth.uid())));

alter table public.schedule_weeks enable row level security;
create policy schedule_weeks_read on public.schedule_weeks for select to authenticated using (public.is_tenant_member(tenant_id));
create policy schedule_weeks_manage on public.schedule_weeks for all to authenticated
  using (public.is_tenant_manager(tenant_id)) with check (public.is_tenant_manager(tenant_id));
create policy schedule_weeks_lead on public.schedule_weeks for all to authenticated
  using (public.is_group_lead(tenant_id, work_group_id)) with check (public.is_group_lead(tenant_id, work_group_id));

alter table public.shift_changes enable row level security;
create policy shift_changes_manager_read on public.shift_changes for select to authenticated using (public.is_tenant_manager(tenant_id));
create policy shift_changes_lead_read on public.shift_changes for select to authenticated using (public.is_group_lead(tenant_id, work_group_id));
