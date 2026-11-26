import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { LOCATION_KINDS, type LocationKind } from "@/lib/presets";
import { suggestPatron } from "@/lib/patrons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Tenant } from "@/routes/wizard";
import { StepCard } from "./StepCard";

const MONTHS = ["Gennaio","Febbraio","Marzo","Aprile","Maggio","Giugno","Luglio","Agosto","Settembre","Ottobre","Novembre","Dicembre"];

export function StepGroup({ tenant, onDone }: { tenant: Tenant | null; onDone: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(tenant?.name ?? "");
  const [tz, setTz] = useState(tenant?.timezone ?? "Europe/Rome");
  const [month, setMonth] = useState(String(tenant?.vacation_year_start_month ?? 1));
  useEffect(() => { if (tenant) { setName(tenant.name); setTz(tenant.timezone); setMonth(String(tenant.vacation_year_start_month)); } }, [tenant]);

  async function saveTenant() {
    if (!name.trim()) { toast.error("Dai un nome al gruppo"); return; }
    try {
      if (tenant) {
        await must(supabase.from("tenants").update({ name, timezone: tz, vacation_year_start_month: Number(month) }).eq("id", tenant.id));
      } else {
        await must(supabase.rpc("create_tenant", { p_name: name, p_timezone: tz, p_vacation_month: Number(month) }));
      }
      await qc.invalidateQueries({ queryKey: ["tenant"] });
      toast.success("Gruppo salvato");
    } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="space-y-6">
      <StepCard title="Il gruppo" hint="Il manager vede sempre tutto il gruppo, senza limitazioni per sede.">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5 md:col-span-3"><Label htmlFor="gname">Nome del gruppo</Label>
            <Input id="gname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Osteria La BotteGaia" /></div>
          <div className="space-y-1.5"><Label htmlFor="tz">Fuso orario</Label>
            <Input id="tz" value={tz} onChange={(e) => setTz(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Inizio anno di maturazione ferie</Label>
            <Select value={month} onValueChange={setMonth}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
            </Select></div>
        </div>
        <Button className="mt-4" onClick={saveTenant}>{tenant ? "Salva gruppo" : "Crea il gruppo"}</Button>
      </StepCard>
      {tenant && <Locations tenantId={tenant.id} onDone={onDone} />}
    </div>
  );
}

type Loc = { id: string; name: string; address: string | null; kind: LocationKind; patron_day: string | null; patron_name: string | null };
type Period = { id: string; location_id: string; label: string; starts_on: string; ends_on: string; day_rollover: string };

function Locations({ tenantId, onDone }: { tenantId: string; onDone: () => void }) {
  const qc = useQueryClient();
  const locsQ = useQuery({
    queryKey: ["locations", tenantId],
    queryFn: () => must(supabase.from("locations").select("id,name,address,kind,patron_day,patron_name").eq("tenant_id", tenantId).order("created_at")) as Promise<Loc[]>,
  });
  const periodsQ = useQuery({
    queryKey: ["rollover", tenantId],
    queryFn: () => must(supabase.from("rollover_periods").select("id,location_id,label,starts_on,ends_on,day_rollover").eq("tenant_id", tenantId).order("starts_on")) as Promise<Period[]>,
  });
  const [n, setN] = useState({ name: "", address: "", kind: "pubblico_esercizio" as LocationKind });
  const newPatron = suggestPatron(n.address);
  const refresh = () => qc.invalidateQueries({ queryKey: ["locations", tenantId] });

  async function addLoc() {
    if (!n.name.trim()) { toast.error("Dai un nome al locale"); return; }
    try {
      await must(supabase.from("locations").insert({ tenant_id: tenantId, name: n.name, address: n.address || null, kind: n.kind }));
      setN({ name: "", address: "", kind: n.kind }); refresh();
    } catch (e) { toast.error((e as Error).message); }
  }
  async function delLoc(id: string) {
    try { await must(supabase.from("locations").delete().eq("id", id)); refresh(); } catch (e) { toast.error((e as Error).message); }
  }

  const locs = locsQ.data ?? [];
  return (
    <StepCard title="I locali" hint="A che ora finisce la vostra giornata di lavoro? Gli orari prima della soglia appartengono al giorno precedente.">
      <div className="space-y-4">
        {locs.map((l) => (
          <div key={l.id} className="rounded-lg border bg-background p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold text-foreground">{l.name}</p>
                <p className="text-sm text-muted-foreground">{LOCATION_KINDS.find((k) => k.value === l.kind)?.label}{l.address ? ` · ${l.address}` : ""}</p>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Elimina ${l.name}`} onClick={() => delLoc(l.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
            <Patron loc={l} onSaved={refresh} />
            <Periods tenantId={tenantId} locationId={l.id} periods={(periodsQ.data ?? []).filter((p) => p.location_id === l.id)} />
          </div>
        ))}
        <div className="grid gap-3 rounded-lg border border-dashed p-4 md:grid-cols-[1fr_1fr_180px_auto] md:items-end">
          <div className="space-y-1.5"><Label htmlFor="lname">Nome locale</Label><Input id="lname" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="laddr">Indirizzo</Label><Input id="laddr" value={n.address} onChange={(e) => setN({ ...n, address: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Tipologia</Label>
            <Select value={n.kind} onValueChange={(v) => setN({ ...n, kind: v as LocationKind })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{LOCATION_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
            </Select></div>
          <Button onClick={addLoc}><Plus className="mr-1 h-4 w-4" />Aggiungi</Button>
        </div>
        {newPatron && <p className="text-sm text-primary">{newPatron.city} · {newPatron.name} · {new Date(`2026-${newPatron.day}T12:00`).toLocaleDateString("it-IT", { day: "numeric", month: "long" })}</p>}
      </div>
      <div className="mt-6 flex justify-end">
        <Button disabled={locs.length === 0} onClick={onDone}>Salva e continua</Button>
      </div>
    </StepCard>
  );
}

function Periods({ tenantId, locationId, periods }: { tenantId: string; locationId: string; periods: Period[] }) {
  const qc = useQueryClient();
  const [p, setP] = useState({ label: "", starts_on: "", ends_on: "", day_rollover: "05:00" });
  const refresh = () => qc.invalidateQueries({ queryKey: ["rollover", tenantId] });
  async function add() {
    if (!p.label || !p.starts_on || !p.ends_on) { toast.error("Completa nome e date del periodo"); return; }
    try {
      await must(supabase.from("rollover_periods").insert({ tenant_id: tenantId, location_id: locationId, ...p }));
      setP({ label: "", starts_on: "", ends_on: "", day_rollover: p.day_rollover }); refresh();
    } catch (e) {
      const m = (e as Error).message;
      toast.error(m.includes("exclusion") || m.includes("conflicting") ? "Il periodo si sovrappone a un altro" : m);
    }
  }
  async function del(id: string) { try { await must(supabase.from("rollover_periods").delete().eq("id", id)); refresh(); } catch (e) { toast.error((e as Error).message); } }
  return (
    <div className="mt-4 border-t pt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Fine giornata per stagione</p>
      <ul className="mt-2 space-y-1 text-sm">
        {periods.map((r) => (
          <li key={r.id} className="flex items-center justify-between">
            <span><b>{r.label}</b> · {r.starts_on} → {r.ends_on} · fine giornata {r.day_rollover.slice(0, 5)}</span>
            <Button variant="ghost" size="icon" aria-label="Elimina periodo" onClick={() => del(r.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
          </li>
        ))}
        {periods.length === 0 && <li className="text-muted-foreground">Nessun periodo: vale la soglia del gruppo (05:00).</li>}
      </ul>
      <div className="mt-2 grid gap-2 md:grid-cols-[1fr_150px_150px_110px_auto]">
        <Input aria-label="Nome periodo" placeholder="Estate" value={p.label} onChange={(e) => setP({ ...p, label: e.target.value })} />
        <Input aria-label="Dal" type="date" value={p.starts_on} onChange={(e) => setP({ ...p, starts_on: e.target.value })} />
        <Input aria-label="Al" type="date" value={p.ends_on} onChange={(e) => setP({ ...p, ends_on: e.target.value })} />
        <Input aria-label="Fine giornata" type="time" value={p.day_rollover} onChange={(e) => setP({ ...p, day_rollover: e.target.value })} />
        <Button variant="secondary" onClick={add}>Aggiungi periodo</Button>
      </div>
    </div>
  );
}

function Patron({ loc, onSaved }: { loc: Loc; onSaved: () => void }) {
  const suggestion = suggestPatron(loc.address);
  const suggestedDay = suggestion?.day ?? "";
  const suggestedName = suggestion?.name ?? "";
  const [date, setDate] = useState("");
  const [nm, setNm] = useState("");
  useEffect(() => {
    setDate(loc.patron_day ? `2026-${loc.patron_day}` : suggestedDay ? `2026-${suggestedDay}` : "");
    setNm(loc.patron_name ?? (!loc.patron_day || loc.patron_day === suggestedDay ? suggestedName : ""));
  }, [loc.id, loc.patron_day, loc.patron_name, suggestedDay, suggestedName]);
  async function save(clear = false) {
    try {
      await must(supabase.from("locations").update(clear ? { patron_day: null, patron_name: null } : { patron_day: date ? date.slice(5) : null, patron_name: nm || null }).eq("id", loc.id));
      if (clear) { setDate(""); setNm(""); }
      toast.success("Patrono salvato"); onSaved();
    } catch (e) { toast.error((e as Error).message); }
  }
  const shown = loc.patron_day ? new Date(`2026-${loc.patron_day}T12:00`).toLocaleDateString("it-IT", { day: "numeric", month: "long" }) : null;
  return (
    <div className="mt-4 border-t pt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Santo patrono locale</p>
      <p className="mt-1 text-sm">{shown ? <span className="rounded-md bg-primary/10 px-2 py-0.5 font-medium text-primary">{loc.patron_name ? `${loc.patron_name} · ` : ""}{shown}</span> : <span className="text-muted-foreground">Non impostato: nel Report paghe valgono solo i festivi nazionali.</span>}</p>
      {suggestion && (!loc.patron_day || !loc.patron_name || loc.patron_day !== suggestion.day || loc.patron_name !== suggestion.name) && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">{suggestion.city} · {suggestion.name} · {new Date(`2026-${suggestion.day}T12:00`).toLocaleDateString("it-IT", { day: "numeric", month: "long" })}</span>
          <Button variant="ghost" size="sm" onClick={() => { setDate(`2026-${suggestion.day}`); setNm(suggestion.name); }}>Usa suggerimento</Button>
        </div>
      )}
      <div className="mt-2 grid gap-2 md:grid-cols-[1fr_170px_auto_auto]">
        <Input aria-label="Nome del patrono" placeholder="San Giovanni Battista" value={nm} onChange={(e) => setNm(e.target.value)} />
        <Input aria-label="Data del patrono" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Button variant="secondary" disabled={!date} onClick={() => save()}>Salva patrono</Button>
        {loc.patron_day && <Button variant="ghost" onClick={() => save(true)}>Rimuovi</Button>}
      </div>
    </div>
  );
}
