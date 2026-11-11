ALTER TABLE public.employee_roles ADD COLUMN level smallint NOT NULL DEFAULT 2;
UPDATE public.employee_roles SET level = 1 WHERE is_primary;
ALTER TABLE public.employee_roles ADD CONSTRAINT employee_roles_level_chk CHECK (level IN (1,2,3));
COMMENT ON COLUMN public.employee_roles.level IS '1 principale, 2 supporto (necessità), 3 estrema necessità';