import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ShareBar } from "@/components/report/ShareBar";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { WEEKDAYS } from "@/lib/presets";
import { addDays } from "@/lib/week";
import { fmtH, leaveInWeek, shiftMinutes } from "@/lib/report";
import { AppShell } from "@/components/app/AppShell";
import type { Tenant } from "@/routes/wizard";

export const Route = createFileRoute("/stampa")({
  validateSearch: (s: Record<string, unknown>) => ({ loc: String(s["loc"] ?? ""), week: String(s["week"] ?? "") }),
  head: () => ({
    meta: [
      { title: "Stampa turni e report settimanale — Turni & Ferie" },
      { name: "description", content: "Foglio turni A4 e report ore, ferie, permessi e malattie per reparto." },
      { property: "og:title", content: "Stampa turni e report settimanale — Turni & Ferie" },
      { property: "og:description", content: "Foglio turni A4 e report ore, ferie, permessi e malattie per reparto." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell title="Stampa settimana">{(t) => <Print tenant={t} />}</AppShell>,
});

type S = { id: string; employee_id: string | null; service_date: string; starts_at: string; ends_at: string;
  roles: { name: string; sort_order: number; departments: { work_group_id: string } | null } | null; service_windows: { label: string; code: string } | null };
const hm = (iso: string) => new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
const isEve = (code: string | null | undefined, startIso: string) => (code ? ["cena", "dopocena", "aperitivo"].includes(code) : new Date(startIso).getHours() >= 17);
const dlabel = (d: string) => new Date(d).toLocaleDateString("it-IT", { day: "numeric", month: "short" });

function Print({ tenant }: { tenant: Tenant }) {
  const { loc, week } = Route.useSearch();
  const end = addDays(week, 6);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [secT, setSecT] = useState(true), [secR, setSecR] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: ["stampa", loc, week], enabled: !!loc && !!week,
    queryFn: async () => {
      const [l, shifts, emps, wgs, weeks, leaves, changes, prim] = await Promise.all([
        must(supabase.from("locations").select("name").eq("id", loc)),
        must(supabase.from("shifts").select("id,employee_id,service_date,starts_at,ends_at,roles(name,sort_order,departments(work_group_id)),service_windows(label,code)")
          .eq("location_id", loc).gte("service_date", week).lte("service_date", end).neq("status", "cancelled").order("starts_at")),
        must(supabase.from("employees").select("id,full_name").eq("tenant_id", tenant.id)),
        must(supabase.from("work_groups").select("id,name").eq("tenant_id", tenant.id).order("sort_order")),
        must(supabase.from("schedule_weeks").select("work_group_id,status").eq("tenant_id", tenant.id).eq("week_start", week)),
        must(supabase.from("leave_requests").select("employee_id,kind,start_date,end_date,debit_centihours").eq("tenant_id", tenant.id).eq("status", "agreed").lte("start_date", end).gte("end_date", week)),
        must(supabase.from("shift_changes").select("work_group_id,reason,before_row").eq("tenant_id", tenant.id).eq("week_start", week)),
        must(supabase.from("employee_roles").select("employee_id,roles(sort_order,departments(work_group_id))").eq("tenant_id", tenant.id).eq("is_primary", true)),
      ]);
      return { name: (l[0] as { name: string } | undefined)?.name ?? "", shifts: shifts as unknown as S[],
        emps: new Map((emps as { id: string; full_name: string }[]).map((e) => [e.id, e.full_name])),
        wgs: wgs as { id: string; name: string }[], weeks: weeks as { work_group_id: string; status: string }[],
        leaves: leaves as { employee_id: string; kind: string; start_date: string; end_date: string; debit_centihours: number }[],
        prim: prim as unknown as { employee_id: string; roles: { sort_order: number; departments: { work_group_id: string } | null } | null }[],
        changes: changes as { work_group_id: string; reason: string; before_row: { employee_id?: string } | null }[] };
    },
  });
  const d = q.data;
  if (!d) return <p className="text-muted-foreground">Caricamento…</p>;
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const allGroups = d.wgs.filter((g) => d.shifts.some((s) => s.roles?.departments?.work_group_id === g.id));
  const groups = allGroups.filter((g) => !off.has(g.id));
  const isConf = (g: string) => d.weeks.some((w) => w.work_group_id === g && w.status === "confirmed");
  const name = (id: string | null) => (id ? d.emps.get(id) ?? "—" : "Da assegnare");
  /** Ordine per mansione principale (come nella sezione Mansioni), poi per nome; "da assegnare" in fondo. */
  const rank = (id: string | null, g: string, gs: S[]) => {
    if (!id) return 9999;
    const p = d.prim.find((x) => x.employee_id === id);
    if (p?.roles && p.roles.departments?.work_group_id === g) return p.roles.sort_order;
    return Math.min(...gs.filter((s) => s.employee_id === id).map((s) => s.roles?.sort_order ?? 100)) + 1000;
  };
  /** Si mostra solo l'entrata: l'uscita è variabile. */
  const tm = (s: S, _g?: string) => hm(s.starts_at);
  const byRole = (g: string, gs: S[]) => (a: string | null, b: string | null) => rank(a, g, gs) - rank(b, g, gs) || name(a).localeCompare(name(b));

  return (
    <div className="space-y-6 text-foreground">
      <div className="space-y-3 rounded-xl border bg-card p-4 print:hidden">
        <Link to="/planning" className="inline-flex items-center rounded-md border px-3 py-1.5 text-sm">← Torna al planning</Link>
        <p className="text-sm text-muted-foreground">Scegli cosa stampare o condividere. Formato A4 orizzontale: una pagina per reparto, con tabella turni (solo entrata) e report ore.</p>
        <div className="flex flex-wrap gap-4 text-sm">
          <span className="font-medium">Reparti:</span>
          {allGroups.map((g) => <label key={g.id} className="flex items-center gap-1.5"><input type="checkbox" checked={!off.has(g.id)}
            onChange={() => setOff((o) => { const n = new Set(o); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; })} />{g.name}</label>)}
          <span className="ml-4 font-medium">Pagine:</span>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={secT} onChange={() => setSecT(!secT)} />Tabella turni</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={secR} onChange={() => setSecR(!secR)} />Report ore</label>
        </div>
        <ShareBar title={`${d.name} · Turni ${dlabel(week)} – ${dlabel(end)}`} getNode={() => ref.current} onPrint={() => window.print()}
          getText={() => groups.map((g) => {
            const gs = d.shifts.filter((s) => s.roles?.departments?.work_group_id === g.id && s.employee_id);
            const people = [...new Set(gs.map((s) => s.employee_id))].sort(byRole(g.id, gs));
            return `*${g.name}*${isConf(g.id) ? "" : " (bozza)"}\n` + people.map((p) => `${name(p)}: ` + gs.filter((s) => s.employee_id === p)
              .map((s) => `${String(WEEKDAYS[(new Date(s.service_date + "T12:00:00").getDay() + 6) % 7] ?? "").slice(0, 3)} ${tm(s, g.id)}`).join(", ")).join("\n");
          }).join("\n\n")} />
      </div>

      <div ref={ref} className="space-y-6 bg-background p-2">
        {groups.length === 0 && <p className="text-muted-foreground">Nessun turno in questa settimana.</p>}
        {groups.map((g) => {
          const gs = d.shifts.filter((s) => s.roles?.departments?.work_group_id === g.id);
          const people = [...new Set(gs.map((s) => s.employee_id))].sort(byRole(g.id, gs));
          const assigned = people.filter((p): p is string => !!p);
          return (
            <section key={g.id} className="print-page space-y-3 border-b pb-6 print:border-0 print:pb-0">
              <h2 className="font-display text-xl print:text-base">{d.name} · {g.name} · {dlabel(week)} – {dlabel(end)}{isConf(g.id) ? "" : " (bozza)"}</h2>
              {secT && <table className="w-full table-fixed border-collapse text-[10px] leading-tight print:text-[9px]">
                <thead><tr><th rowSpan={2} className="w-28 border p-1 text-left">Persona</th>{days.map((dd, i) => <th key={dd} colSpan={2} className="border p-1">{String(WEEKDAYS[i] ?? "").slice(0, 3)} {dlabel(dd)}</th>)}</tr>
                <tr>{days.map((dd) => [<th key={dd + "p"} className="border px-0.5 font-normal">Pranzo</th>, <th key={dd + "c"} className="border px-0.5 font-normal">Cena</th>])}</tr></thead>
                <tbody>{people.map((p) => (
                  <tr key={p ?? "x"}>
                    <td className="border p-1 font-medium">{name(p)}</td>
                    {days.flatMap((dd) => [false, true].map((ev) => <td key={dd + ev} className="border p-1 text-center align-top">
                      {gs.filter((s) => s.employee_id === p && s.service_date === dd && isEve(s.service_windows?.code, s.starts_at) === ev).map((s) => <div key={s.id}>{tm(s)}</div>)}
                    </td>))}
                  </tr>
                ))}</tbody>
              </table>}
              {secR && <table className="w-full border-collapse text-[10px] leading-tight print:text-[9px]">
                <thead><tr className="bg-muted"><th className="border p-1 text-left">Persona</th><th className="border p-1">Turni</th><th className="border p-1">Ore</th><th className="border p-1">Ferie h</th><th className="border p-1">Permessi h</th><th className="border p-1">Malattia (turni)</th></tr></thead>
                <tbody>{assigned.map((p) => {
                  const mine = gs.filter((s) => s.employee_id === p);
                  const min = mine.reduce((a, s) => a + shiftMinutes(s), 0);
                  const lv = (k: string[]) => d.leaves.filter((l) => l.employee_id === p && k.includes(l.kind)).reduce((a, l) => a + leaveInWeek(l, week, end), 0) / 100;
                  const sick = d.changes.filter((c) => c.reason === "malattia" && c.work_group_id === g.id && c.before_row?.employee_id === p).length;
                  return (
                    <tr key={p}>
                      <td className="border p-1 font-medium">{name(p)}</td>
                      <td className="border p-1 text-center">{mine.length}</td>
                      <td className="border p-1 text-center">{fmtH(min)}</td>
                      <td className="border p-1 text-center">{lv(["ferie"]) || "—"}</td>
                      <td className="border p-1 text-center">{lv(["permesso", "rol", "ex_festivita"]) || "—"}</td>
                      <td className="border p-1 text-center">{sick || "—"}</td>
                    </tr>
                  );
                })}</tbody>
              </table>}
              {secR && <p className="text-[9px] text-muted-foreground">Ore ipotetiche sui turni pianificati. Ferie e permessi approvati ripartiti sulla settimana.</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
