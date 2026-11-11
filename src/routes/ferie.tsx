import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Check, Plus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { vacationYear } from "@/lib/presets";
import { daysBetween } from "@/lib/week";
import { AppShell } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Tenant } from "@/routes/wizard";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/ferie")({
  head: () => ({
    meta: [
      { title: "Ferie e permessi — Turni & Ferie" },
      { name: "description", content: "Richieste di ferie e permessi, approvazione e saldi in ore di ogni persona." },
      { property: "og:title", content: "Ferie e permessi — Turni & Ferie" },
      { property: "og:description", content: "Richieste di ferie e permessi, approvazione e saldi in ore di ogni persona." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell title="Ferie e permessi">{(t) => <Leave tenant={t} />}</AppShell>,
});

type Kind = "ferie" | "permesso" | "rol" | "ex_festivita";
const KINDS: { v: Kind; l: string }[] = [{ v: "ferie", l: "Ferie" }, { v: "permesso", l: "Permesso" }, { v: "rol", l: "ROL" }, { v: "ex_festivita", l: "Ex festività" }];
const STATUS: Record<string, string> = { proposed: "Da approvare", agreed: "Approvata", rejected: "Rifiutata", cancelled: "Annullata" };
type Req = { id: string; employee_id: string; kind: Kind; status: string; start_date: string; end_date: string; debit_centihours: number };
type Led = { employee_id: string; leave_kind: Kind; amount_centihours: number };
const h = (c: number) => (c / 100).toLocaleString("it-IT", { maximumFractionDigits: 2 });
/** Istante locale (fuso del browser): giorno + ora, con eventuale giorno in più. */
const span = (d: string, t: string, plus: number) => { const x = new Date(`${d}T${t}:00`); x.setDate(x.getDate() + plus); return x.toISOString(); };
const fd = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" });

function Leave({ tenant }: { tenant: Tenant }) {
  const qc = useQueryClient();
  const year = vacationYear(tenant.vacation_year_start_month);
  const key = ["leave", tenant.id, year];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [emps, reqs, led] = await Promise.all([
        must(supabase.from("employees").select("id,full_name").eq("tenant_id", tenant.id).eq("active", true).order("full_name")),
        must(supabase.from("leave_requests").select("id,employee_id,kind,status,start_date,end_date,debit_centihours").eq("tenant_id", tenant.id).order("start_date", { ascending: false }).limit(200)),
        must(supabase.from("leave_ledger").select("employee_id,leave_kind,amount_centihours").eq("tenant_id", tenant.id).eq("vacation_year", year)),
      ]);
      return { emps: emps as { id: string; full_name: string }[], reqs: reqs as Req[], led: led as Led[] };
    },
  });
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) toast.success(ok); await qc.invalidateQueries({ queryKey: key }); } catch (e) { toast.error((e as Error).message); } };
  const d = q.data;
  if (!d) return <p className="text-muted-foreground">Caricamento…</p>;
  const name = (id: string) => d.emps.find((e) => e.id === id)?.full_name ?? "—";
  const bal = (id: string, k: Kind) => d.led.filter((l) => l.employee_id === id && l.leave_kind === k).reduce((s, l) => s + l.amount_centihours, 0);

  const approve = (r: Req) => run(async () => {
    await must(supabase.from("leave_requests").update({ status: "agreed", decided_at: new Date().toISOString() }).eq("id", r.id));
    await must(supabase.from("leave_ledger").insert({ tenant_id: tenant.id, employee_id: r.employee_id, leave_kind: r.kind, vacation_year: year, kind: "usage", amount_centihours: -r.debit_centihours, leave_request_id: r.id, note: `${fd(r.start_date)}–${fd(r.end_date)}` }));
  }, "Richiesta approvata, ore scalate");
  const setStatus = (r: Req, status: "rejected" | "cancelled") => run(async () => {
    await must(supabase.from("leave_requests").update({ status, decided_at: new Date().toISOString() }).eq("id", r.id));
    if (r.status === "agreed") await must(supabase.from("leave_ledger").insert({ tenant_id: tenant.id, employee_id: r.employee_id, leave_kind: r.kind, vacation_year: year, kind: "adjustment", amount_centihours: r.debit_centihours, leave_request_id: r.id, note: "Annullamento" }));
  }, status === "rejected" ? "Richiesta rifiutata" : "Richiesta annullata, ore restituite");

  return (
    <div className="space-y-6">
      <NewRequest tenantId={tenant.id} emps={d.emps} run={run} />
      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <h2 className="font-display text-2xl text-foreground">Richieste</h2>
        {d.reqs.length === 0 && <p className="mt-3 text-muted-foreground">Nessuna richiesta.</p>}
        <div className="mt-3 divide-y">
          {d.reqs.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="w-40 font-medium text-foreground">{name(r.employee_id)}</span>
              <span className="w-24">{KINDS.find((k) => k.v === r.kind)?.l}</span>
              <span className="w-36 text-muted-foreground">{fd(r.start_date)}{r.end_date !== r.start_date && ` – ${fd(r.end_date)}`}</span>
              <span className="w-16">{h(r.debit_centihours)} h</span>
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", r.status === "agreed" ? "bg-primary text-primary-foreground" : r.status === "proposed" ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>{STATUS[r.status]}</span>
              <div className="ml-auto flex gap-1">
                {r.status === "proposed" && <>
                  <Button size="sm" onClick={() => approve(r)}><Check className="mr-1 h-3.5 w-3.5" />Approva</Button>
                  <Button size="sm" variant="ghost" onClick={() => setStatus(r, "rejected")}>Rifiuta</Button>
                </>}
                {r.status === "agreed" && <Button size="sm" variant="ghost" onClick={() => setStatus(r, "cancelled")}><X className="mr-1 h-3.5 w-3.5" />Annulla</Button>}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <h2 className="font-display text-2xl text-foreground">Saldi {year}</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted-foreground"><th className="py-1 pr-4 font-medium">Persona</th>{KINDS.map((k) => <th key={k.v} className="py-1 pr-4 font-medium">{k.l}</th>)}</tr></thead>
            <tbody>
              {d.emps.map((e) => (
                <tr key={e.id} className="border-t">
                  <td className="py-1.5 pr-4 font-medium text-foreground">{e.full_name}</td>
                  {KINDS.map((k) => { const v = bal(e.id, k.v); return <td key={k.v} className={cn("py-1.5 pr-4", v < 0 && "text-destructive")}>{h(v)} h</td>; })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function NewRequest({ tenantId, emps, run }: { tenantId: string; emps: { id: string; full_name: string }[]; run: (f: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const today = new Date().toISOString().slice(0, 10);
  const [emp, setEmp] = useState(emps[0]?.id ?? "");
  const [kind, setKind] = useState<Kind>("ferie");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [hours, setHours] = useState("");
  const [fromPart, setFromPart] = useState<"day" | "eve">("day");
  const [toPart, setToPart] = useState<"day" | "lunch">("day");
  const days = Math.max(daysBetween(from, to), 1) - (fromPart === "eve" ? 0.5 : 0) - (toPart === "lunch" ? 0.5 : 0);
  const suggested = Math.max(days, 0.5) * 8;
  return (
    <section className="rounded-xl border bg-card p-5 shadow-sm">
      <h2 className="font-display text-2xl text-foreground">Nuova richiesta</h2>
      <p className="mt-1 text-sm text-muted-foreground">Puoi iniziare dalla cena del primo giorno o finire dopo il pranzo dell'ultimo: i turni liberi restano assegnabili. Le ore si scalano dal saldo solo quando la richiesta viene approvata.</p>
      <form className="mt-4 grid gap-3 md:grid-cols-6" onSubmit={(e) => { e.preventDefault(); if (!emp) return;
        const c = Math.round(Number((hours || String(suggested)).replace(",", ".")) * 100);
        run(() => must(supabase.from("leave_requests").insert({ tenant_id: tenantId, employee_id: emp, kind, start_date: from, end_date: to < from ? from : to,
          ...(fromPart === "eve" || toPart === "lunch" ? { starts_at: span(from, fromPart === "eve" ? "16:00" : "05:00", 0), ends_at: span(to < from ? from : to, toPart === "lunch" ? "16:00" : "05:00", toPart === "lunch" ? 0 : 1) } : {}),
          debit_centihours: c, status: "proposed", source: "manual" } as never)), "Richiesta inserita");
        setHours(""); }}>
        <select aria-label="Persona" className="h-9 rounded-md border bg-background px-2 text-sm md:col-span-2" value={emp} onChange={(e) => setEmp(e.target.value)}>
          {emps.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
        </select>
        <select aria-label="Tipo" className="h-9 rounded-md border bg-background px-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
          {KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}
        </select>
        <Input aria-label="Dal" type="date" value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); }} />
        <Input aria-label="Al" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        <select aria-label="Primo giorno" className="h-9 rounded-md border bg-background px-2 text-sm md:col-span-3" value={fromPart} onChange={(e) => setFromPart(e.target.value as "day" | "eve")}>
          <option value="day">Primo giorno: intera giornata</option><option value="eve">Primo giorno: solo dalla cena</option>
        </select>
        <select aria-label="Ultimo giorno" className="h-9 rounded-md border bg-background px-2 text-sm md:col-span-3" value={toPart} onChange={(e) => setToPart(e.target.value as "day" | "lunch")}>
          <option value="day">Ultimo giorno: intera giornata</option><option value="lunch">Ultimo giorno: fino al pranzo</option>
        </select>
        <Input aria-label="Ore da scalare" inputMode="decimal" placeholder={`${suggested} h`} value={hours} onChange={(e) => setHours(e.target.value)} />
        <Button type="submit" className="md:col-span-6 md:justify-self-start" disabled={emps.length === 0}><Plus className="mr-1 h-4 w-4" />Inserisci richiesta</Button>
      </form>
    </section>
  );
}
