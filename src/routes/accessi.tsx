import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app/AppShell";
import { InvitesManager } from "@/components/access/InvitesManager";

export const Route = createFileRoute("/accessi")({
  head: () => ({
    meta: [
      { title: "Accessi e inviti — Turni & Ferie" },
      { name: "description", content: "Invita manager, responsabili e dipendenti del ristorante e gestisci chi ha accesso." },
      { property: "og:title", content: "Accessi e inviti — Turni & Ferie" },
      { property: "og:description", content: "Invita manager, responsabili e dipendenti del ristorante e gestisci chi ha accesso." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell title="Accessi esterni e inviti">{(t) => <InvitesManager tenantId={t.id} tenantName={t.name} />}</AppShell>,
});
