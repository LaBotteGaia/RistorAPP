ALTER TABLE public.employees
  ADD COLUMN email text,
  ADD COLUMN exempt_from_clock boolean NOT NULL DEFAULT false,
  ADD COLUMN pin_hash text,
  ADD COLUMN pin_failed smallint NOT NULL DEFAULT 0,
  ADD COLUMN pin_locked_until timestamptz;

ALTER TABLE public.locations
  ADD COLUMN clock_settings jsonb NOT NULL DEFAULT '{"qr_seconds":45,"auto_close_hours":12,"tolerance_min":15,"pin_fallback":true}'::jsonb,
  ADD COLUMN kiosk_pin_hash text;

CREATE TABLE public.kiosk_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Tablet',
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
GRANT SELECT, UPDATE, DELETE ON public.kiosk_devices TO authenticated;
GRANT ALL ON public.kiosk_devices TO service_role;
ALTER TABLE public.kiosk_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY kiosk_devices_manage ON public.kiosk_devices FOR ALL TO authenticated
  USING (public.is_tenant_manager(tenant_id)) WITH CHECK (public.is_tenant_manager(tenant_id));

CREATE TABLE public.time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  shift_id uuid REFERENCES public.shifts(id) ON DELETE SET NULL,
  clock_in timestamptz NOT NULL,
  clock_out timestamptz,
  in_method text NOT NULL DEFAULT 'qr',
  out_method text,
  auto_closed boolean NOT NULL DEFAULT false,
  note text,
  edited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX time_entries_emp_idx ON public.time_entries (employee_id, clock_in DESC);
CREATE INDEX time_entries_tenant_idx ON public.time_entries (tenant_id, clock_in);
GRANT SELECT, UPDATE, DELETE ON public.time_entries TO authenticated;
GRANT ALL ON public.time_entries TO service_role;
ALTER TABLE public.time_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY time_entries_read ON public.time_entries FOR SELECT TO authenticated
  USING (public.is_tenant_manager(tenant_id) OR employee_id IN (SELECT e.id FROM public.employees e WHERE e.user_id = (SELECT auth.uid())));
CREATE POLICY time_entries_manage ON public.time_entries FOR UPDATE TO authenticated
  USING (public.is_tenant_manager(tenant_id)) WITH CHECK (public.is_tenant_manager(tenant_id));
CREATE POLICY time_entries_delete ON public.time_entries FOR DELETE TO authenticated
  USING (public.is_tenant_manager(tenant_id));

CREATE TABLE public.employee_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'altro',
  path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_documents TO authenticated;
GRANT ALL ON public.employee_documents TO service_role;
ALTER TABLE public.employee_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY employee_documents_manage ON public.employee_documents FOR ALL TO authenticated
  USING (public.is_tenant_manager(tenant_id)) WITH CHECK (public.is_tenant_manager(tenant_id));
CREATE POLICY employee_documents_own ON public.employee_documents FOR SELECT TO authenticated
  USING (employee_id IN (SELECT e.id FROM public.employees e WHERE e.user_id = (SELECT auth.uid())));

CREATE POLICY hr_docs_manager ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'hr-docs' AND public.is_tenant_manager(((storage.foldername(name))[1])::uuid))
  WITH CHECK (bucket_id = 'hr-docs' AND public.is_tenant_manager(((storage.foldername(name))[1])::uuid));
CREATE POLICY hr_docs_own ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'hr-docs' AND EXISTS (SELECT 1 FROM public.employees e WHERE e.id::text = (storage.foldername(name))[2] AND e.user_id = (SELECT auth.uid())));

CREATE OR REPLACE FUNCTION public._close_stale_entries(p_tenant uuid, p_employee uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare n int;
begin
  update public.time_entries t set
    clock_out = greatest(t.clock_in + interval '1 minute', coalesce((select s.ends_at from public.shifts s where s.id = t.shift_id), t.clock_in + interval '8 hours')),
    out_method = 'auto', auto_closed = true
  from public.locations l
  where l.id = t.location_id and t.tenant_id = p_tenant and t.clock_out is null
    and (p_employee is null or t.employee_id = p_employee)
    and t.clock_in < now() - make_interval(hours => coalesce((l.clock_settings->>'auto_close_hours')::int, 12));
  get diagnostics n = row_count;
  return n;
end $$;
REVOKE ALL ON FUNCTION public._close_stale_entries(uuid, uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.attendance_refresh(p_tenant uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if not public.is_tenant_manager(p_tenant) then raise exception 'Accesso negato' using errcode = 'insufficient_privilege'; end if;
  return public._close_stale_entries(p_tenant, null);
end $$;
REVOKE ALL ON FUNCTION public.attendance_refresh(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.attendance_refresh(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public._punch(p_employee uuid, p_location uuid, p_method text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare e public.employees; op public.time_entries; sid uuid; ts timestamptz := now();
begin
  select * into e from public.employees where id = p_employee;
  if e.id is null or not e.active then raise exception 'Collaboratore non trovato'; end if;
  if e.exempt_from_clock then raise exception '% non deve timbrare (accordo a forfait)', e.full_name; end if;
  perform public._close_stale_entries(e.tenant_id, e.id);
  select * into op from public.time_entries where employee_id = e.id and clock_out is null order by clock_in desc limit 1;
  if op.id is not null then
    if ts - op.clock_in < interval '1 minute' then
      return jsonb_build_object('action', 'duplicate', 'name', e.full_name, 'at', op.clock_in);
    end if;
    update public.time_entries set clock_out = ts, out_method = p_method where id = op.id;
    return jsonb_build_object('action', 'out', 'name', e.full_name, 'at', ts, 'since', op.clock_in);
  end if;
  select s.id into sid from public.shifts s
    where s.employee_id = e.id and s.location_id = p_location and s.status <> 'cancelled'
      and s.starts_at between ts - interval '4 hours' and ts + interval '4 hours'
    order by abs(extract(epoch from s.starts_at - ts)) limit 1;
  insert into public.time_entries (tenant_id, location_id, employee_id, shift_id, clock_in, in_method)
    values (e.tenant_id, p_location, e.id, sid, ts, p_method);
  return jsonb_build_object('action', 'in', 'name', e.full_name, 'at', ts);
end $$;
REVOKE ALL ON FUNCTION public._punch(uuid, uuid, text) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public._kiosk(p_token text)
RETURNS public.kiosk_devices LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
declare k public.kiosk_devices;
begin
  select * into k from public.kiosk_devices where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and revoked_at is null;
  if k.id is null then raise exception 'Tablet non registrato o revocato' using errcode = 'insufficient_privilege'; end if;
  return k;
end $$;
REVOKE ALL ON FUNCTION public._kiosk(text) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public._qr_code(p_secret text, p_window bigint)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  select substr(encode(extensions.hmac(p_window::text, p_secret, 'sha256'), 'hex'), 1, 20)
$$;
REVOKE ALL ON FUNCTION public._qr_code(text, bigint) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.kiosk_register(p_location uuid, p_name text DEFAULT 'Tablet')
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare tok text := encode(extensions.gen_random_bytes(24), 'hex'); t uuid;
begin
  select tenant_id into t from public.locations where id = p_location;
  if t is null or not public.is_tenant_manager(t) then raise exception 'Accesso negato' using errcode = 'insufficient_privilege'; end if;
  insert into public.kiosk_devices (tenant_id, location_id, name, token_hash)
    values (t, p_location, coalesce(nullif(trim(p_name), ''), 'Tablet'), encode(extensions.digest(tok, 'sha256'), 'hex'));
  return tok;
end $$;
REVOKE ALL ON FUNCTION public.kiosk_register(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.kiosk_register(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.kiosk_info(p_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
declare k public.kiosk_devices; l public.locations; tn text; qs int; w bigint; ep numeric := extract(epoch from now());
begin
  k := public._kiosk(p_token);
  select * into l from public.locations where id = k.location_id;
  select name into tn from public.tenants where id = k.tenant_id;
  qs := greatest(15, coalesce((l.clock_settings->>'qr_seconds')::int, 45));
  w := floor(ep / qs)::bigint;
  return jsonb_build_object('device', k.id, 'location', l.name, 'tenant', tn, 'qr_seconds', qs,
    'pin_fallback', coalesce((l.clock_settings->>'pin_fallback')::boolean, true),
    'has_unlock_pin', l.kiosk_pin_hash is not null,
    'code', public._qr_code(k.token_hash, w), 'expires_in', ceil((w + 1) * qs - ep));
end $$;
REVOKE ALL ON FUNCTION public.kiosk_info(text) FROM public;
GRANT EXECUTE ON FUNCTION public.kiosk_info(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.kiosk_staff(p_token text)
RETURNS TABLE(id uuid, full_name text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
declare k public.kiosk_devices;
begin
  k := public._kiosk(p_token);
  return query select e.id, e.full_name from public.employees e
    where e.tenant_id = k.tenant_id and e.active and not e.exempt_from_clock and e.pin_hash is not null
    order by e.full_name;
end $$;
REVOKE ALL ON FUNCTION public.kiosk_staff(text) FROM public;
GRANT EXECUTE ON FUNCTION public.kiosk_staff(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.kiosk_pin_punch(p_token text, p_employee uuid, p_pin text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare k public.kiosk_devices; e public.employees; l public.locations;
begin
  k := public._kiosk(p_token);
  select * into l from public.locations where id = k.location_id;
  if not coalesce((l.clock_settings->>'pin_fallback')::boolean, true) then raise exception 'Timbratura con PIN disattivata in questo locale'; end if;
  select * into e from public.employees where id = p_employee and tenant_id = k.tenant_id;
  if e.id is null or e.pin_hash is null then raise exception 'PIN non impostato'; end if;
  if e.pin_locked_until is not null and e.pin_locked_until > now() then raise exception 'Troppi tentativi: riprova tra qualche minuto'; end if;
  if extensions.crypt(coalesce(p_pin, ''), e.pin_hash) <> e.pin_hash then
    update public.employees set pin_failed = case when pin_failed + 1 >= 5 then 0 else pin_failed + 1 end,
      pin_locked_until = case when pin_failed + 1 >= 5 then now() + interval '10 minutes' else pin_locked_until end
    where id = e.id;
    return jsonb_build_object('action', 'bad_pin');
  end if;
  update public.employees set pin_failed = 0, pin_locked_until = null where id = e.id;
  return public._punch(e.id, k.location_id, 'pin');
end $$;
REVOKE ALL ON FUNCTION public.kiosk_pin_punch(text, uuid, text) FROM public;
GRANT EXECUTE ON FUNCTION public.kiosk_pin_punch(text, uuid, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.kiosk_unlock(p_token text, p_pin text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
declare k public.kiosk_devices; h text;
begin
  k := public._kiosk(p_token);
  select kiosk_pin_hash into h from public.locations where id = k.location_id;
  return h is not null and extensions.crypt(coalesce(p_pin, ''), h) = h;
end $$;
REVOKE ALL ON FUNCTION public.kiosk_unlock(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.kiosk_unlock(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.clock_scan(p_device uuid, p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare k public.kiosk_devices; l public.locations; qs int; w bigint; i int; ok boolean := false; eid uuid;
begin
  if auth.uid() is null then raise exception 'Accesso richiesto' using errcode = 'insufficient_privilege'; end if;
  select * into k from public.kiosk_devices where id = p_device and revoked_at is null;
  if k.id is null then raise exception 'QR non valido'; end if;
  select * into l from public.locations where id = k.location_id;
  qs := greatest(15, coalesce((l.clock_settings->>'qr_seconds')::int, 45));
  w := floor(extract(epoch from now()) / qs)::bigint;
  for i in 0..greatest(1, ceil(120.0 / qs)::int) loop
    if public._qr_code(k.token_hash, w - i) = p_code then ok := true; end if;
  end loop;
  if not ok then raise exception 'QR scaduto: inquadra di nuovo il codice sul tablet'; end if;
  select id into eid from public.employees where user_id = auth.uid() and tenant_id = k.tenant_id limit 1;
  if eid is null then raise exception 'Il tuo account non è collegato a una scheda del personale'; end if;
  return public._punch(eid, k.location_id, 'qr');
end $$;
REVOKE ALL ON FUNCTION public.clock_scan(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.clock_scan(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_my_pin(p_pin text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if p_pin !~ '^[0-9]{4}$' then raise exception 'Il PIN deve avere 4 cifre'; end if;
  update public.employees set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')), pin_failed = 0, pin_locked_until = null
    where user_id = auth.uid();
  if not found then raise exception 'Il tuo account non è collegato a una scheda del personale'; end if;
end $$;
REVOKE ALL ON FUNCTION public.set_my_pin(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_my_pin(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_employee_pin(p_employee uuid, p_pin text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare t uuid;
begin
  select tenant_id into t from public.employees where id = p_employee;
  if t is null or not public.is_tenant_manager(t) then raise exception 'Accesso negato' using errcode = 'insufficient_privilege'; end if;
  if p_pin is not null and p_pin !~ '^[0-9]{4}$' then raise exception 'Il PIN deve avere 4 cifre'; end if;
  update public.employees set pin_hash = case when p_pin is null then null else extensions.crypt(p_pin, extensions.gen_salt('bf')) end,
    pin_failed = 0, pin_locked_until = null where id = p_employee;
end $$;
REVOKE ALL ON FUNCTION public.set_employee_pin(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_employee_pin(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_kiosk_pin(p_location uuid, p_pin text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare t uuid;
begin
  select tenant_id into t from public.locations where id = p_location;
  if t is null or not public.is_tenant_manager(t) then raise exception 'Accesso negato' using errcode = 'insufficient_privilege'; end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception 'Il PIN deve avere 4 cifre'; end if;
  update public.locations set kiosk_pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')) where id = p_location;
end $$;
REVOKE ALL ON FUNCTION public.set_kiosk_pin(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_kiosk_pin(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.my_contract()
RETURNS TABLE(kind public.contract_kind, weekly_contract_minutes int, valid_from date, valid_to date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select c.kind, c.weekly_contract_minutes, lower(c.valid_period), upper(c.valid_period)
  from public.employment_contracts c join public.employees e on e.id = c.employee_id
  where e.user_id = auth.uid() order by lower(c.valid_period) desc limit 1
$$;
REVOKE ALL ON FUNCTION public.my_contract() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_contract() TO authenticated;