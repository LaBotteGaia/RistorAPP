import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app/AppShell";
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
  return <AppShell title="Anagrafica e mansioni">{(t) => <PeopleManager tenantId={t.id} vacationStartMonth={t.vacation_year_start_month} />}</AppShell>;
}
