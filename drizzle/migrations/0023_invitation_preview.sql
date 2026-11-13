CREATE OR REPLACE FUNCTION public.invitation_preview(p_token text)
RETURNS TABLE(email text, role public.member_role, tenant_name text, status text, expired boolean, has_account boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select i.email, i.role, t.name, i.status, i.expires_at < now(),
         exists(select 1 from auth.users u where lower(u.email) = lower(i.email))
  from public.tenant_invitations i join public.tenants t on t.id = i.tenant_id
  where i.token = p_token and length(p_token) >= 20
$$;
REVOKE ALL ON FUNCTION public.invitation_preview(text) FROM public;
GRANT EXECUTE ON FUNCTION public.invitation_preview(text) TO anon, authenticated;
