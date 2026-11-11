import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { addDays } from "@/lib/week";
import { fmtH, shiftMinutes } from "@/lib/report";
import { AppShell } from "@/components/app/AppShell";
import { LocationTabs, useLocations } from "@/components/wizard/LocationTabs";
import type { Tenant } from "@/routes/wizard";

export const Route = createFileRoute("/archivio")({
  head: () => ({
    meta: [
      { title: "Archivio settimane — Turni & Ferie" },
      { name: "description", content: "Storico delle settimane di turni, con stato per reparto, ore totali e stampa." },
      { property: "og:title", content: "Archivio settimane — Turni & Ferie" },
      { property: "og:description", content: "Storico delle settimane di turni, con stato per reparto, ore totali e stampa." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell title="Archivio settimane">{(t) => <Archive tenant={t} />}</AppShell>,
});

const dl = (d: string) => new Date(d).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });

function Archive({ tenant }: { tenant: Tenant }) {
  const locs = useLocations(tenant.id).data ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const loc = locs.find((l) => l.id === sel) ?? locs[0];
  const q = useQuery({
    queryKey: ["archivio", loc?.id], enabled: !!loc,
    queryFn: async () => {
      const [shifts, weeks, wgs] = await Promise.all([
        must(supabase.from("shifts").select("service_date,starts_at,ends_at,roles(departments(work_group_id))").eq("location_id", loc!.id).neq("status", "cancelled").order("service_date", { ascending: false }).limit(5000)),
        must(supabase.from("schedule_weeks").select("work_group_id,week_start,status").eq("tenant_id", tenant.id)),
        must(supabase.from("work_groups").select("id,name").eq("tenant_id", tenant.id).order("sort_order")),
      ]);
      const ss = shifts as unknown as { service_date: string; starts_at: string; ends_at: string; roles: { departments: { work_group_id: string } | null } | null }[];
      const map = new Map<string, { n: number; min: number; wg: Set<string> }>();
      for (const s of ss) {
        const d = new Date(s.service_date); const wk = addDays(s.service_date, -((d.getUTCDay() + 6) % 7));
        const e = map.get(wk) ?? { n: 0, min: 0, wg: new Set() };
        e.n++; e.min += shiftMinutes(s); if (s.roles?.departments) e.wg.add(s.roles.departments.work_group_id);
        map.set(wk, e);
      }
      return { rows: [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])), weeks: weeks as { work_group_id: string; week_start: string; status: string }[],
        wgs: new Map((wgs as { id: string; name: string }[]).map((g) => [g.id, g.name])) };
    },
  });
  return (
    <div className="space-y-4">
      <LocationTabs locs={locs} value={loc?.id ?? null} onChange={setSel} />
      {q.data && q.data.rows.length === 0 && <p className="text-muted-foreground">Nessuna settimana generata finora.</p>}
      <ul className="divide-y rounded-lg border bg-card">
        {q.data?.rows.map(([wk, e]) => (
          <li key={wk} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-48">
              <p className="font-medium">{dl(wk)} – {dl(addDays(wk, 6))}</p>
              <p className="text-sm text-muted-foreground">{e.n} turni · {fmtH(e.min)} ore</p>
            </div>
            <div className="flex flex-wrap gap-1">
              {[...e.wg].map((g) => {
                const c = q.data!.weeks.some((w) => w.week_start === wk && w.work_group_id === g && w.status === "confirmed");
                return <span key={g} className={c ? "rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground" : "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"}>{q.data!.wgs.get(g)} · {c ? "confermata" : "bozza"}</span>;
              })}
            </div>
            <Link to="/stampa" search={{ loc: loc!.id, week: wk }} className="ml-auto inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm hover:bg-muted"><Printer className="h-4 w-4" />Stampa e report</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
