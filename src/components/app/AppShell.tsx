import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { must } from "@/lib/db";
import { myRole } from "@/lib/landing";
import type { Tenant } from "@/routes/wizard";

const NAV = [
  { to: "/planning", label: "Planning" },
  { to: "/ferie", label: "Ferie e permessi" },
  { to: "/persone", label: "Anagrafica" },
  { to: "/accessi", label: "Accessi esterni e inviti" },
  { to: "/archivio", label: "Archivio settimane" },
  { to: "/marcatempo", label: "Marcatempo e presenze" },
  { to: "/paghe", label: "Report paghe" },
  { to: "/wizard", label: "Configurazione" },
] as const;

export function AppShell({ title, children, wide = false }: { title: string; children: (t: Tenant) => ReactNode; wide?: boolean }) {
  const w = wide ? "max-w-[2400px] xl:px-10" : "max-w-6xl";
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!loading && !user) navigate({ to: "/auth" }); }, [loading, user, navigate]);
  const t = useQuery({
    queryKey: ["tenant", user?.id], enabled: !!user, staleTime: 5 * 60_000,
    queryFn: async () => ((await must(supabase.from("tenants").select("id,name,timezone,vacation_year_start_month,setup_step").order("created_at").limit(1)))[0] ?? null) as Tenant | null,
  });
  const role = useQuery({ queryKey: ["myRole", user?.id], enabled: !!user, staleTime: 5 * 60_000, queryFn: myRole });
  const employee = role.data === "employee";
  const nav = employee ? [{ to: "/me", label: "Area personale" }] as const : [...NAV, { to: "/me", label: "Area personale" }] as const;
  useEffect(() => { if (employee && !["/me"].includes(window.location.pathname)) navigate({ to: "/me", replace: true }); }, [employee, navigate]);
  if (!t.data || role.isLoading) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Caricamento…</div>;
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card print:hidden">
        <div className={`mx-auto flex ${w} items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6 sm:py-4`}>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold uppercase tracking-widest text-primary">{t.data.name}</p>
            <h1 className="truncate font-display text-xl text-foreground sm:text-2xl">{title}</h1>
          </div>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild><Button variant="outline" size="icon" className="ml-auto shrink-0" aria-label="Apri menù"><Menu className="h-5 w-5" /></Button></SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader><SheetTitle className="font-display text-xl">{t.data.name}</SheetTitle></SheetHeader>
              <nav className="mt-6 flex flex-col gap-1">
                {nav.map((n) => (
                  <Link key={n.to} to={n.to} onClick={() => setOpen(false)} className="rounded-md px-3 py-2.5 text-base text-foreground hover:bg-muted" activeProps={{ className: "bg-primary text-primary-foreground hover:bg-primary" }}>{n.label}</Link>
                ))}
                <button className="mt-4 rounded-md px-3 py-2.5 text-left text-base text-muted-foreground hover:bg-muted" onClick={() => supabase.auth.signOut()}>Esci</button>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </header>
      <main className={`mx-auto ${w} px-4 py-5 sm:px-6 sm:py-8 print:max-w-none print:p-0`}>{children(t.data)}</main>
    </div>
  );
}
