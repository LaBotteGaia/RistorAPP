alter table public.department_day_slots add column service_window_id uuid references public.service_windows(id) on delete cascade;
alter table public.department_day_slots add column end_time time;