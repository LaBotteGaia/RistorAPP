import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { must } from "@/lib/db";
import type { Tenant } from "@/routes/wizard";

const NAV = [
  { to: "/planning", label: "Planning" },
  { to: "/ferie", label: "Ferie e permessi" },
  { to: "/persone", label: "Anagrafica" },
  { to: "/wizard", label: "Configurazione" },
] as const;

export function AppShell({ title, children }: { title: string; children: (t: Tenant) => ReactNode }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { if (!loading && !user) navigate({ to: "/auth" }); }, [loading, user, navigate]);
  const t = useQuery({
    queryKey: ["tenant", user?.id], enabled: !!user,
    queryFn: async () => ((await must(supabase.from("tenants").select("id,name,timezone,vacation_year_start_month,setup_step").order("created_at").limit(1)))[0] ?? null) as Tenant | null,
  });
  if (!t.data) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Caricamento…</div>;
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">{t.data.name}</p>
            <h1 className="font-display text-2xl text-foreground">{title}</h1>
          </div>
          <nav className="flex flex-wrap gap-1">
            {NAV.map((n) => (
              <Link key={n.to} to={n.to} className="rounded-md px-3 py-1.5 text-sm text-foreground hover:bg-muted" activeProps={{ className: "bg-primary text-primary-foreground hover:bg-primary" }}>{n.label}</Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children(t.data)}</main>
    </div>
  );
}
