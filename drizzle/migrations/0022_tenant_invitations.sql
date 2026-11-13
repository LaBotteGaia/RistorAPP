CREATE TABLE public.tenant_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  email text NOT NULL,
  role public.member_role NOT NULL DEFAULT 'employee',
  employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  work_group_ids uuid[] NOT NULL DEFAULT '{}',
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18), 'hex'),
  status text NOT NULL DEFAULT 'pending',
  invited_by uuid DEFAULT auth.uid(),
  accepted_by uuid,
  accepted_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_invitations TO authenticated;
GRANT ALL ON public.tenant_invitations TO service_role;
ALTER TABLE public.tenant_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_invitations_manage ON public.tenant_invitations FOR ALL TO authenticated
  USING (public.is_tenant_manager(tenant_id)) WITH CHECK (public.is_tenant_manager(tenant_id) AND role <> 'owner');

CREATE OR REPLACE FUNCTION public.accept_invitation(p_token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare inv public.tenant_invitations; g uuid;
begin
  if auth.uid() is null then raise exception 'Accesso richiesto' using errcode = 'insufficient_privilege'; end if;
  select * into inv from public.tenant_invitations where token = p_token for update;
  if inv.id is null or inv.status <> 'pending' then raise exception 'Invito non valido o già usato'; end if;
  if inv.expires_at < now() then raise exception 'Invito scaduto'; end if;
  if lower(inv.email) <> lower(coalesce(auth.jwt()->>'email','')) then raise exception 'Questo invito è per un altro indirizzo email'; end if;
  insert into public.tenant_members (tenant_id, user_id, role) values (inv.tenant_id, auth.uid(), inv.role)
    on conflict (tenant_id, user_id) do update set role = excluded.role where public.tenant_members.role <> 'owner';
  foreach g in array inv.work_group_ids loop
    insert into public.member_work_groups (tenant_id, user_id, work_group_id) values (inv.tenant_id, auth.uid(), g) on conflict do nothing;
  end loop;
  if inv.employee_id is not null then
    update public.employees set user_id = auth.uid() where id = inv.employee_id and tenant_id = inv.tenant_id;
  end if;
  update public.tenant_invitations set status = 'accepted', accepted_by = auth.uid(), accepted_at = now() where id = inv.id;
  return inv.tenant_id;
end $$;
REVOKE ALL ON FUNCTION public.accept_invitation(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_invitation(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.tenant_access_list(p_tenant uuid)
RETURNS TABLE(user_id uuid, email text, role public.member_role, employee_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select m.user_id, u.email::text, m.role, (select e.full_name from public.employees e where e.user_id = m.user_id and e.tenant_id = m.tenant_id limit 1)
  from public.tenant_members m join auth.users u on u.id = m.user_id
  where m.tenant_id = p_tenant and public.is_tenant_manager(p_tenant)
$$;
REVOKE ALL ON FUNCTION public.tenant_access_list(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.tenant_access_list(uuid) TO authenticated;