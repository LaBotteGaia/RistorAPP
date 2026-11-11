CREATE INDEX IF NOT EXISTS shifts_loc_date_idx ON public.shifts (location_id, service_date) WHERE status <> 'cancelled';
CREATE OR REPLACE FUNCTION public.batch_assign_shifts(p_assignments jsonb)
RETURNS integer LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$
  WITH a AS (SELECT (x->>'id')::uuid id, (x->>'employee_id')::uuid eid FROM jsonb_array_elements(p_assignments) x),
  u AS (UPDATE public.shifts s SET employee_id = a.eid FROM a WHERE s.id = a.id RETURNING 1)
  SELECT count(*)::int FROM u;
$$;
GRANT EXECUTE ON FUNCTION public.batch_assign_shifts(jsonb) TO authenticated;