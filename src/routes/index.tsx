import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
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
    if (!loading && !user) navigate({ to: "/auth", replace: true });
  }, [loading, user, navigate]);
  return <main className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">Caricamento…</main>;
}

