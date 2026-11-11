import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { must } from "@/lib/db";
import { PeopleManager } from "@/components/people/PeopleManager";

export const Route = createFileRoute("/persone")({
  head: () => ({
    meta: [
      { title: "Anagrafica e mansioni — Turni & Ferie" },
      { name: "description", content: "Persone del gruppo di locali, locali in cui lavorano, mansioni e saldi ferie." },
      { property: "og:title", content: "Anagrafica e mansioni — Turni & Ferie" },
      { property: "og:description", content: "Persone del gruppo di locali, locali in cui lavorano, mansioni e saldi ferie." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PeoplePage,
});

function PeoplePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { if (!loading && !user) navigate({ to: "/auth" }); }, [loading, user, navigate]);
  const t = useQuery({
    queryKey: ["tenant", user?.id], enabled: !!user,
    queryFn: async () => (await must(supabase.from("tenants").select("id,name,timezone,vacation_year_start_month,setup_step").order("created_at").limit(1)))[0] ?? null,
  });
  if (!t.data) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Caricamento…</div>;
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-6 py-4">
          <Link to="/wizard" className="text-muted-foreground hover:text-foreground" aria-label="Torna alla configurazione"><ArrowLeft className="h-5 w-5" /></Link>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">{t.data.name}</p>
            <h1 className="font-display text-2xl text-foreground">Anagrafica e mansioni</h1>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-8">
        <PeopleManager tenantId={t.data.id} vacationStartMonth={t.data.vacation_year_start_month} />
      </main>
    </div>
  );
}
