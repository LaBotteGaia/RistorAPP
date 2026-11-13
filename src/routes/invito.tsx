import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { landingPath } from "@/lib/landing";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/invito")({
  validateSearch: (s: Record<string, unknown>) => ({ token: String(s["token"] ?? "") }),
  head: () => ({
    meta: [
      { title: "Invito al ristorante — Turni & Ferie" },
      { name: "description", content: "Accetta l'invito per consultare turni e ferie del tuo ristorante." },
      { property: "og:title", content: "Invito al ristorante — Turni & Ferie" },
      { property: "og:description", content: "Accetta l'invito per consultare turni e ferie del tuo ristorante." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Invite,
});

function Invite() {
  const { token } = Route.useSearch();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [err, setErr] = useState<string | null>(null);
  const done = useRef(false);
  useEffect(() => {
    if (loading || !token) return;
    if (!user) { sessionStorage.setItem("invite_token", token); navigate({ to: "/auth" }); return; }
    if (done.current) return; done.current = true;
    supabase.rpc("accept_invitation", { p_token: token }).then(async ({ error }) => {
      sessionStorage.removeItem("invite_token");
      if (error) { setErr(error.message); return; }
      navigate({ to: await landingPath(), replace: true });
    });
  }, [loading, user, token, navigate]);
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-sm rounded-xl border bg-card p-8 text-center">
        <h1 className="font-display text-2xl">Invito</h1>
        {err ? <><p className="mt-3 text-sm text-destructive">{err}</p>
          <Button className="mt-4" variant="outline" onClick={() => supabase.auth.signOut().then(() => navigate({ to: "/auth" }))}>Entra con un altro account</Button></>
          : <p className="mt-3 text-sm text-muted-foreground">{token ? "Collegamento al ristorante…" : "Link di invito non valido."}</p>}
      </div>
    </main>
  );
}
