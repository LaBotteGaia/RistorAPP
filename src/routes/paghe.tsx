import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, FileSpreadsheet, Printer } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { buildPayroll, dailyPairs, fmtHM, parseHM, type PAbsence, type PayRow } from "@/lib/payroll";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Tenant } from "@/routes/wizard";

const TITLE = "Report paghe mensile — Turni & Ferie";
const DESC = "Ore lavorate, ferie, permessi e malattia del mese per il consulente del lavoro, modificabili ed esportabili in Excel.";
export const Route = createFileRoute("/paghe")({
  head: () => ({ meta: [
    { title: TITLE }, { name: "description", content: DESC },
    { property: "og:title", content: TITLE }, { property: "og:description", content: DESC },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <AppShell title="Report paghe" wide>{(t) => <Paghe tenant={t} />}</AppShell>,
});

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayOf = (iso: string) => ymd(new Date(iso));
const hhmm = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "");
const COLS: { k: keyof PayRow; l: string }[] = [
  { k: "worked", l: "Ore Lavorate" }, { k: "ferie", l: "Ore Ferie" }, { k: "permessi", l: "Ore Permessi" }, { k: "malattia", l: "Ore Malattia" },
  { k: "domenica", l: "Ore Domenica" }, { k: "festivi", l: "Ore Festivi infrasett." }, { k: "festiviDomenica", l: "Ore Festivi di domenica" },
  { k: "assenze", l: "Assenze" }, { k: "paid", l: "Tot Ore retribuite" }, { k: "permessiDaPagare", l: "Ore permessi da pagare" },
];

function Paghe({ tenant }: { tenant: Tenant }) {
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); d.setHours(0, 0, 0, 0); return d; });
  const next = new Date(month); next.setMonth(next.getMonth() + 1);
  const q = useQuery({
    queryKey: ["paghe", tenant.id, ymd(month)],
    queryFn: async () => {
      const wkFrom = new Date(month); wkFrom.setDate(wkFrom.getDate() - 7);
      const [emps, roles, rawEntries, changes, leaves, locs] = await Promise.all([
        must(supabase.from("employees").select("id,full_name,active").eq("tenant_id", tenant.id).order("full_name")),
        must(supabase.from("employee_roles").select("employee_id,is_primary,level,roles(departments(name))").eq("tenant_id", tenant.id)),
        must(supabase.from("time_entries").select("employee_id,clock_in,clock_out,location_id").eq("tenant_id", tenant.id).gte("clock_in", month.toISOString()).lt("clock_in", next.toISOString()).order("clock_in")),
        must(supabase.from("shift_changes").select("reason,before_row").eq("tenant_id", tenant.id).gte("week_start", ymd(wkFrom)).lt("week_start", ymd(next))),
        must(supabase.from("leave_requests").select("employee_id,kind,start_date,end_date,debit_centihours").eq("tenant_id", tenant.id).eq("status", "agreed").lte("start_date", ymd(new Date(+next - 864e5))).gte("end_date", ymd(month))),
        must(supabase.from("locations").select("id,patron_day").eq("tenant_id", tenant.id)),
      ]);
      const pat = new Map(locs.map((l) => [l.id, l.patron_day]));
      const entries = rawEntries.map((e) => ({ ...e, patron: pat.get(e.location_id) ?? null }));
      return { emps, roles, entries, changes, leaves };
    },
  });

  const days = useMemo(() => { const out: string[] = []; for (const d = new Date(month); d < next; d.setDate(d.getDate() + 1)) out.push(ymd(d)); return out; }, [month]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = useMemo(() => {
    if (!q.data) return null;
    const { emps, roles, entries, changes, leaves } = q.data;
    const abs: PAbsence[] = [];
    for (const c of changes) {
      const b = c.before_row as { employee_id?: string; service_date?: string; starts_at?: string; ends_at?: string } | null;
      if (!b?.employee_id || !b.service_date || !days.includes(b.service_date) || !b.starts_at || !b.ends_at) continue;
      abs.push({ employee_id: b.employee_id, date: b.service_date, reason: c.reason, minutes: Math.round((+new Date(b.ends_at) - +new Date(b.starts_at)) / 60000) });
    }
    for (const l of leaves) {
      const total = (+new Date(l.end_date) - +new Date(l.start_date)) / 864e5 + 1;
      const inMonth = days.filter((d) => d >= l.start_date && d <= l.end_date);
      inMonth.forEach((d) => abs.push({ employee_id: l.employee_id, date: d, reason: l.kind === "ferie" ? "ferie" : "permesso", minutes: Math.round((l.debit_centihours * 0.6) / total) }));
    }
    // solo chi ha effettivamente lavorato nel mese
    const active = emps.filter((e) => entries.some((x) => x.employee_id === e.id));
    const rows = buildPayroll(active.map((e) => e.id), entries, abs);
    const dept = (id: string) => {
      const r = roles.filter((x) => x.employee_id === id).sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.level - b.level)[0];
      return (r?.roles as { departments: { name: string } | null } | null)?.departments?.name ?? "Altro";
    };
    return { emps: active, rows, entries, dept };
  }, [q.data, days]);

  // valori modificabili (in ore decimali), ripartono dai calcolati quando cambia il mese
  const [edit, setEdit] = useState<Record<string, Record<string, string>>>({});
  useEffect(() => { setEdit({}); }, [month]);
  const val = (r: PayRow, k: keyof PayRow) => edit[r.employee_id]?.[k] ?? String(k === "assenze" ? r[k] : fmtHM(r[k] as number));
  const set = (id: string, k: string, v: string) => setEdit((s) => ({ ...s, [id]: { ...s[id], [k]: v } }));
  const name = (id: string) => data?.emps.find((e) => e.id === id)?.full_name ?? "";
  const label = month.toLocaleDateString("it-IT", { month: "long", year: "numeric" });

  const exportXlsx = async () => {
    if (!data) return;
    const XLSX = await import("xlsx");
    const T = "[$-F400]h:mm:ss\\ AM/PM", H = "[h]:mm";
    const frac = (iso: string | null | undefined) => { if (!iso) return null; const d = new Date(iso); return (d.getHours() * 60 + d.getMinutes()) / 1440; };
    const wb = XLSX.utils.book_new();
    const order = ["Cucina", "Sala"];
    const depts = [...new Set(data.emps.map((e) => data.dept(e.id)))].sort((x, y) => (order.indexOf(x) + 99) % 99 - (order.indexOf(y) + 99) % 99);
    const link: Record<string, string> = {};
    for (const dp of depts) {
      const ws: Record<string, unknown> = {};
      const sn = dp.slice(0, 31);
      const put = (r: number, c: number, cell: Record<string, unknown>) => { ws[XLSX.utils.encode_cell({ r, c })] = cell; };
      const people = data.emps.filter((e) => data.dept(e.id) === dp);
      const last = days.length + 3; // riga (0-based) del totale
      people.forEach((p, i) => {
        const c = i * 6;
        put(0, c + 1, { t: "s", v: "Dipendente" }); put(1, c + 1, { t: "s", v: p.full_name });
        ["Data", "Entrata 1", "Uscita 1", "Entrata 2", "Uscita 2", "Totale ore"].forEach((h, j) => put(2, c + j, { t: "s", v: h }));
        const pairs = dailyPairs(data.entries.filter((x) => x.employee_id === p.id), days, dayOf);
        days.forEach((d, r) => {
          const row = r + 3, [y, m, dd] = d.split("-").map(Number);
          put(row, c, { t: "d", v: new Date(Date.UTC(y!, m! - 1, dd!)), z: "dd/mm/yy" });
          const pr = pairs[r]?.pairs ?? [];
          [pr[0]?.clock_in, pr[0]?.clock_out, pr[1]?.clock_in, pr[1]?.clock_out].forEach((v, j) => { const f = frac(v); if (f !== null) put(row, c + 1 + j, { t: "n", v: f, z: T }); });
          const A = (k: number) => XLSX.utils.encode_cell({ r: row, c: c + k });
          put(row, c + 5, { t: "n", f: `MOD(${A(2)}-${A(1)},1)+MOD(${A(4)}-${A(3)},1)`, z: T });
        });
        const col = XLSX.utils.encode_col(c + 5);
        put(last, c, { t: "s", v: "Tot Mensile" });
        put(last, c + 5, { t: "n", f: `SUM(${col}4:${col}${last})`, z: H });
        link[p.id] = `'${sn}'!${col}${last + 1}`;
      });
      ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: last, c: Math.max(people.length * 6 - 1, 5) } });
      ws["!cols"] = Array.from({ length: people.length * 6 }, (_, k) => ({ wch: k % 6 === 0 ? 10 : 9 }));
      XLSX.utils.book_append_sheet(wb, ws as never, sn);
    }
    const rep: Record<string, unknown> = {};
    const put = (r: number, c: number, cell: Record<string, unknown>) => { rep[XLSX.utils.encode_cell({ r, c })] = cell; };
    put(0, 0, { t: "s", v: "Dipendente" }); COLS.forEach((c, j) => put(0, j + 1, { t: "s", v: c.l }));
    const ordered = depts.flatMap((dp) => data.rows.filter((r) => data.dept(r.employee_id) === dp));
    ordered.forEach((r, i) => {
      const row = i + 1, n = row + 1;
      put(row, 0, { t: "s", v: name(r.employee_id) });
      const hm = (k: keyof PayRow) => parseHM(val(r, k)) / 1440;
      put(row, 1, { t: "n", f: link[r.employee_id] ?? "0", z: H });
      (["ferie", "permessi", "malattia", "domenica", "festivi", "festiviDomenica"] as const).forEach((k, j) => put(row, 2 + j, { t: "n", v: hm(k), z: H }));
      put(row, 8, { t: "n", v: Number(val(r, "assenze")) || 0 });
      put(row, 9, { t: "n", f: `B${n}+C${n}+D${n}+E${n}`, z: H });
      put(row, 10, { t: "n", v: hm("permessiDaPagare"), z: H });
    });
    rep["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: ordered.length, c: 10 } });
    rep["!cols"] = [{ wch: 24 }, ...COLS.map(() => ({ wch: 14 }))];
    XLSX.utils.book_append_sheet(wb, rep as never, "Report");
    XLSX.writeFile(wb, `Conteggio_ore_mensili_dipendenti_${label.replace(/\s+/g, "_")}.xlsx`, { cellDates: true });
  };

  return (
    <div className="space-y-5 print:bg-white">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Button size="icon" variant="outline" aria-label="Mese precedente" onClick={() => { const d = new Date(month); d.setMonth(d.getMonth() - 1); setMonth(d); }}><ChevronLeft className="h-4 w-4" /></Button>
        <span className="min-w-40 text-center font-display text-lg capitalize">{label}</span>
        <Button size="icon" variant="outline" aria-label="Mese successivo" onClick={() => { const d = new Date(month); d.setMonth(d.getMonth() + 1); setMonth(d); }}><ChevronRight className="h-4 w-4" /></Button>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => window.print()}><Printer className="mr-1.5 h-4 w-4" />Stampa</Button>
          <Button onClick={exportXlsx} disabled={!data}><FileSpreadsheet className="mr-1.5 h-4 w-4" />Scarica Excel</Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground print:hidden">Ore in formato ore:minuti (6:30 = sei ore e mezza). Domeniche, festivi infrasettimanali e festivi di domenica (es. 4 ottobre 2026) sono colonne separate, già comprese nelle ore lavorate. Il patrono si imposta per ogni locale in Configurazione. Puoi correggere ogni cella prima di scaricare: le modifiche valgono solo per il file, le presenze restano invariate. L'Excel contiene un foglio per reparto con le timbrature giornaliere e il foglio Report.</p>
      <h2 className="hidden text-lg font-semibold capitalize print:block">{tenant.name} — Report ore {label}</h2>
      {!data ? <p className="text-muted-foreground">Caricamento…</p> : (
        <div className="overflow-x-auto rounded-xl border bg-card print:border-0">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left text-muted-foreground"><th className="p-2">Dipendente</th>{COLS.map((c) => <th key={c.k} className={`p-2 text-right ${c.k === "festiviDomenica" ? "bg-primary/10 text-primary" : ""}`}>{c.l}</th>)}</tr></thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.employee_id} className="border-b last:border-0">
                  <td className="p-2 font-medium">{name(r.employee_id)}</td>
                  {COLS.map((c) => (
                    <td key={c.k} className={`p-1 text-right ${c.k === "festiviDomenica" ? "bg-primary/10" : ""}`}>
                      <Input className="ml-auto h-8 w-20 text-right tabular-nums print:border-0 print:p-0" inputMode="text" value={val(r, c.k)} onChange={(e) => set(r.employee_id, c.k, e.target.value)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
