import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, LogOut, Save, SkipForward } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { must } from "@/lib/db";
import { WIZARD_STEPS } from "@/lib/presets";
import { Button } from "@/components/ui/button";
import { StepGroup } from "@/components/wizard/StepGroup";
import { StepStructure } from "@/components/wizard/StepStructure";
import { StepRoles } from "@/components/wizard/StepRoles";
import { StepWeek } from "@/components/wizard/StepWeek";
import { StepContracts } from "@/components/wizard/StepContracts";
import { PeopleManager } from "@/components/people/PeopleManager";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/wizard")({
  head: () => ({
    meta: [
      { title: "Configurazione del gruppo — Turni & Ferie" },
      { name: "description", content: "Wizard in sei passi: gruppo, struttura operativa, mansioni, contratti, presidio e persone." },
      { property: "og:title", content: "Configurazione del gruppo — Turni & Ferie" },
      { property: "og:description", content: "Wizard in sei passi: gruppo, struttura operativa, mansioni, contratti, presidio e persone." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WizardPage,
});

export type Tenant = { id: string; name: string; timezone: string; vacation_year_start_month: number; setup_step: number };

function WizardPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  useEffect(() => { if (!loading && !user) navigate({ to: "/auth" }); }, [loading, user, navigate]);

  const tenantQ = useQuery({
    queryKey: ["tenant", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const rows = await must(supabase.from("tenants").select("id,name,timezone,vacation_year_start_month,setup_step").order("created_at").limit(1));
      return (rows[0] ?? null) as Tenant | null;
    },
  });
  const tenant = tenantQ.data ?? null;
  const [view, setView] = useState<number | null>(null);
  const current = view ?? Math.min(tenant?.setup_step ?? 1, 6);
  const reached = tenant?.setup_step ?? 1;

  async function advance(step: number) {
    if (!tenant) return;
    const next = Math.max(reached, step + 1);
    await must(supabase.from("tenants").update({ setup_step: next }).eq("id", tenant.id));
    await qc.invalidateQueries({ queryKey: ["tenant"] });
    if (step === 6) { toast.success("Configurazione completata"); navigate({ to: "/planning" }); return; }
    setView(Math.min(step + 1, 6));
  }

  if (loading || !user || tenantQ.isLoading) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Caricamento…</div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">Configurazione</p>
            <h1 className="font-display text-2xl text-foreground">{tenant?.name ?? "Nuovo gruppo di locali"}</h1>
          </div>
          <Button variant="ghost" size="sm" onClick={() => supabase.auth.signOut()}><LogOut className="mr-2 h-4 w-4" />Esci</Button>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-8 md:grid-cols-[220px_1fr]">
        <nav aria-label="Passi" className="space-y-1">
          {WIZARD_STEPS.map((s) => {
            const done = reached > s.n;
            const enabled = !!tenant && s.n <= reached;
            return (
              <button key={s.n} disabled={!enabled} onClick={() => setView(s.n)}
                className={cn("flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors",
                  current === s.n ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted",
                  !enabled && "cursor-not-allowed opacity-50 hover:bg-transparent")}>
                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-display text-xs",
                  current === s.n ? "border-primary-foreground" : "border-border")}>
                  {done ? <Check className="h-3.5 w-3.5" /> : s.n}
                </span>
                {s.title}
              </button>
            );
          })}
        </nav>
        <section>
          {tenant && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2">
              {reached > 6 ? (
                <>
                  <Button variant="outline" size="sm" onClick={() => (current > 1 ? setView(current - 1) : navigate({ to: "/planning" }))}>
                    <ArrowLeft className="mr-2 h-4 w-4" />Torna
                  </Button>
                  <Button size="sm" onClick={async () => { await qc.invalidateQueries(); toast.success("Configurazione salvata"); navigate({ to: "/planning" }); }}>
                    <Save className="mr-2 h-4 w-4" />Salva
                  </Button>
                </>
              ) : (
                <>
                  <span className="text-sm text-muted-foreground">Ogni passo si salva da solo: puoi fermarti e riprendere più tardi.</span>
                  <Button variant="outline" size="sm" onClick={() => { toast.success("Configurazione salvata: riprendi quando vuoi da questa pagina"); navigate({ to: "/planning" }); }}>
                    <SkipForward className="mr-2 h-4 w-4" />Salta e riprendi più tardi
                  </Button>
                </>
              )}
            </div>
          )}
          {current === 1 && <StepGroup tenant={tenant} onDone={() => advance(1)} />}
          {current === 2 && tenant && <StepStructure tenant={tenant} onDone={() => advance(2)} />}
          {current === 3 && tenant && <StepRoles tenant={tenant} onDone={() => advance(3)} />}
          {current === 5 && tenant && <StepWeek tenant={tenant} onDone={() => advance(5)} />}
          {current === 4 && tenant && <StepContracts tenant={tenant} onDone={() => advance(4)} />}
          {current === 6 && tenant && (
            <div className="space-y-6">
              <PeopleManager tenantId={tenant.id} vacationStartMonth={tenant.vacation_year_start_month} />
              <div className="flex flex-wrap items-center justify-end gap-3">
                {reached > 6 && <span className="font-medium text-primary">Configurazione completata.</span>}
                {reached > 6
                  ? <Button asChild><Link to="/planning">Vai al planning</Link></Button>
                  : <Button onClick={() => advance(6)}>Completa la configurazione</Button>}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
