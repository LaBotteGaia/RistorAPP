ALTER TABLE public.employee_roles ADD COLUMN is_primary boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX employee_roles_one_primary ON public.employee_roles (employee_id) WHERE is_primary;