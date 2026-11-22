import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { landingPath, takeScanReturn } from "@/lib/landing";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Turni & Ferie — configura il tuo gruppo di locali" },
      { name: "description", content: "Configura gruppi di lavoro, fasce e mansioni dei tuoi locali in sei passi." },
      { property: "og:title", content: "Turni & Ferie — configura il tuo gruppo di locali" },
      { property: "og:description", content: "Configura gruppi di lavoro, fasce e mansioni dei tuoi locali in sei passi." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && user) { const scan = takeScanReturn(); if (scan) { window.location.replace(scan); return; } const inv = sessionStorage.getItem("invite_token"); if (inv) { navigate({ to: "/invito", search: { token: inv }, replace: true }); return; } landingPath().then((to) => navigate({ to, replace: true })); }
  }, [loading, user, navigate]);

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-20 md:flex-row md:items-end">
        <div className="flex-1">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">Turni & Ferie</p>
          <h1 className="mt-4 font-display text-5xl leading-tight text-foreground md:text-6xl">
            La giornata finisce quando chiude l'ultimo tavolo.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            Configura il gruppo di locali partendo dai gruppi di lavoro: Sala, Cucina, Pizzeria, Bar.
            Sei passi, preset per tipologia, salvataggio a ogni passo.
          </p>
          <Button asChild size="lg" className="mt-8">
            <Link to="/auth">Inizia la configurazione</Link>
          </Button>
        </div>
        <ol className="w-full max-w-xs space-y-2 border-l-2 border-primary/30 pl-5 text-sm text-muted-foreground">
          {["Gruppo e locali", "Struttura operativa", "Mansioni e deflusso", "Contratti e regole", "Presidio minimo", "Persone, ferie e verifica"].map((t, i) => (
            <li key={t}><span className="mr-2 font-display text-primary">{i + 1}</span>{t}</li>
          ))}
        </ol>
      </div>
    </main>
  );
}
