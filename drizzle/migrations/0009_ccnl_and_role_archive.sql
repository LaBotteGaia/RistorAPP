ALTER TABLE public.locations ADD COLUMN ccnl text NOT NULL DEFAULT 'turismo' CHECK (ccnl IN ('turismo','pubblici_esercizi','commercio','agricoltura','altro'));
ALTER TABLE public.roles ADD COLUMN archived_at timestamptz;

CREATE OR REPLACE FUNCTION public.delete_role(p_role uuid) RETURNS text
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  DELETE FROM public.employee_roles WHERE role_id = p_role;
  IF EXISTS (SELECT 1 FROM public.shifts WHERE role_id = p_role) THEN
    DELETE FROM public.department_day_slots WHERE role_id = p_role;
    DELETE FROM public.coverage_requirements WHERE role_id = p_role;
    UPDATE public.roles SET archived_at = now(), code = code || '_arch_' || left(id::text, 8) WHERE id = p_role;
    RETURN 'archived';
  END IF;
  DELETE FROM public.roles WHERE id = p_role;
  RETURN 'deleted';
END $$;
GRANT EXECUTE ON FUNCTION public.delete_role(uuid) TO authenticated;