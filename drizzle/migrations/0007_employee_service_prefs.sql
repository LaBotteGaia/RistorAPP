CREATE TABLE public.employee_service_prefs (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  window_code text NOT NULL DEFAULT '*',
  pref text NOT NULL CHECK (pref IN ('never','always')),
  PRIMARY KEY (employee_id, weekday, window_code)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_service_prefs TO authenticated;
GRANT ALL ON public.employee_service_prefs TO service_role;
ALTER TABLE public.employee_service_prefs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "prefs manager all" ON public.employee_service_prefs FOR ALL TO authenticated
  USING (public.is_tenant_manager(tenant_id)) WITH CHECK (public.is_tenant_manager(tenant_id));