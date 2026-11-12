import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Pencil, Plus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { latestVersionId, must } from "@/lib/db";
import { PRESET_WINDOWS, WEEKDAYS, slugify } from "@/lib/presets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Tenant } from "@/routes/wizard";
import { StepCard } from "./StepCard";
import { LocationTabs, useLocations, type Loc } from "./LocationTabs";

type Dept = { id: string; name: string };
type Role = { id: string; department_id: string; name: string };
type Slot = { id: string; department_id: string; weekday: number; start_time: string; end_time: string | null; headcount: number; role_id: string | null; service_window_id: string | null };
type Win = { id: string; label: string; code: string };
type Closure = { department_id: string; weekday: number };
type RunFn = (f: () => Promise<unknown>) => Promise<void>;
type Ctx = { tenantId: string; locId: string; versionId: string; run: RunFn; wins: Win[] };

export function StepWeek({ tenant, onDone }: { tenant: Tenant; onDone: () => void }) {
  const locs = useLocations(tenant.id).data ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const loc = locs.find((l) => l.id === sel) ?? locs[0];
  return (
    <div className="space-y-6">
      <StepCard title="Settimana tipo" hint="Per ogni reparto e giorno: chiusura oppure gli ingressi di ogni fascia (pranzo, cena…), con orario, persone e mansione. L'ora di fine è facoltativa: se vuota vale la chiusura della fascia.">
        <LocationTabs locs={locs} value={loc?.id ?? null} onChange={setSel} />
      </StepCard>
      {loc && <LocationWeek key={loc.id} tenantId={tenant.id} loc={loc} />}
      <div className="flex justify-end"><Button onClick={onDone}>Salva e continua</Button></div>
    </div>
  );
}

function LocationWeek({ tenantId, loc }: { tenantId: string; loc: Loc }) {
  const qc = useQueryClient();
  const key = ["week", loc.id];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const versionId = await latestVersionId(loc.id);
      const [depts, roles, slots, closures, wins] = await Promise.all([
        must(supabase.from("departments").select("id,name").eq("location_id", loc.id).order("name")),
        must(supabase.from("roles").select("id,department_id,name").eq("location_id", loc.id).is("archived_at", null).order("sort_order").order("name")),
        must(supabase.from("department_day_slots").select("id,department_id,weekday,start_time,end_time,headcount,role_id,service_window_id").eq("config_version_id", versionId).order("start_time")),
        must(supabase.from("department_day_closures").select("department_id,weekday").eq("config_version_id", versionId)),
        must(supabase.from("service_windows").select("id,label,code").eq("location_id", loc.id).order("sort_order")),
      ]);
      return { versionId, depts: depts as Dept[], roles: roles as Role[], slots: slots as Slot[], closures: closures as Closure[], wins: wins as Win[] };
    },
  });
  const run: RunFn = async (f) => { try { await f(); await qc.invalidateQueries({ queryKey: key }); } catch (e) { toast.error((e as Error).message); } };
  if (!q.data) return <p className="text-muted-foreground">Caricamento…</p>;
  const { versionId, depts, roles, slots, closures, wins } = q.data;
  if (depts.length === 0) return <p className="text-muted-foreground">Attiva almeno un gruppo di lavoro al passo 2 per questo locale.</p>;
  const ctx: Ctx = { tenantId, locId: loc.id, versionId, run, wins };

  const closeAll = (wd: number, closed: boolean) => run(async () => {
    if (closed) await must(supabase.from("department_day_closures").upsert(depts.map((d) => ({ tenant_id: tenantId, location_id: loc.id, config_version_id: versionId, department_id: d.id, weekday: wd })), { onConflict: "config_version_id,department_id,weekday" }));
    else await must(supabase.from("department_day_closures").delete().eq("config_version_id", versionId).eq("weekday", wd));
  });

  // Settimana tipo senza date: parte dal primo giorno di apertura dopo una chiusura (es. chiuso lunedì → da martedì a lunedì).
  const closedAll = (wd: number) => depts.every((d) => closures.some((c) => c.department_id === d.id && c.weekday === wd));
  const startWd = [1, 2, 3, 4, 5, 6, 7].find((wd) => !closedAll(wd) && closedAll(wd === 1 ? 7 : wd - 1)) ?? 1;
  const order = [0, 1, 2, 3, 4, 5, 6].map((i) => ((startWd - 1 + i) % 7) + 1);

  return (
    <>
      <WindowsCard ctx={ctx} />
      <StepCard title={`Giorni di chiusura · ${loc.name}`} hint="Chiude tutti i reparti del locale in quel giorno.">
        <div className="flex flex-wrap gap-4">
          {WEEKDAYS.map((name, i) => {
            const wd = i + 1;
            const all = depts.every((d) => closures.some((c) => c.department_id === d.id && c.weekday === wd));
            return <label key={wd} className="flex items-center gap-2 text-sm"><Switch checked={all} onCheckedChange={(c) => closeAll(wd, c)} />{name} chiuso</label>;
          })}
        </div>
      </StepCard>
      {depts.map((d) => (
        <StepCard key={d.id} title={`${d.name} · ${loc.name}`} hint={`Settimana standard senza date, da ${(WEEKDAYS[startWd - 1] ?? "").toLowerCase()} a ${(WEEKDAYS[order[6]! - 1] ?? "").toLowerCase()}. Il planning la copia su ogni nuova settimana.`}>
          <div className="space-y-3">
            {order.map((wd) => (
              <DayRow key={wd} ctx={ctx} dept={d} weekday={wd} name={WEEKDAYS[wd - 1] ?? ""}
                roles={roles.filter((r) => r.department_id === d.id)}
                slots={slots.filter((s) => s.department_id === d.id && s.weekday === wd)}
                {...prevDay(slots.filter((s) => s.department_id === d.id), wd, order)}
                openDays={order.filter((x) => x !== wd && !closures.some((c) => c.department_id === d.id && c.weekday === x))}
                closed={closures.some((c) => c.department_id === d.id && c.weekday === wd)} />
            ))}
          </div>
        </StepCard>
      ))}
    </>
  );
}

/** Il giorno precedente più vicino che ha ingressi (salta giorni chiusi o vuoti). */
function prevDay(deptSlots: Slot[], weekday: number, order: number[]): { prevSlots: Slot[]; prevName: string } {
  for (let i = order.indexOf(weekday) - 1; i >= 0; i--) {
    const wd = order[i]!;
    const list = deptSlots.filter((s) => s.weekday === wd);
    if (list.length) return { prevSlots: list, prevName: (WEEKDAYS[wd - 1] ?? "").toLowerCase() };
  }
  return { prevSlots: [], prevName: "" };
}

function DayRow({ ctx, dept, weekday, name, roles, slots, prevSlots, prevName, openDays, closed }: { ctx: Ctx; dept: Dept; weekday: number; name: string; roles: Role[]; slots: Slot[]; prevSlots: Slot[]; prevName: string; openDays: number[]; closed: boolean }) {
  const { tenantId, locId, versionId, run, wins } = ctx;
  const copyRow = (s: Slot) => ({ start_time: s.start_time, end_time: s.end_time, headcount: s.headcount, role_id: s.role_id, service_window_id: s.service_window_id });
  const base = { tenant_id: tenantId, location_id: locId, config_version_id: versionId, department_id: dept.id, weekday };
  const setClosed = (c: boolean) => run(() => c
    ? must(supabase.from("department_day_closures").insert(base))
    : must(supabase.from("department_day_closures").delete().eq("config_version_id", versionId).eq("department_id", dept.id).eq("weekday", weekday)));
  const copyPrev = () => run(async () => {
    await must(supabase.from("department_day_slots").delete().eq("config_version_id", versionId).eq("department_id", dept.id).eq("weekday", weekday));
    if (prevSlots.length) await must(supabase.from("department_day_slots").insert(prevSlots.map((s) => ({ ...base, ...copyRow(s) }))));
  });
  const copyToAll = () => run(async () => {
    if (!openDays.length) return;
    await must(supabase.from("department_day_slots").delete().eq("config_version_id", versionId).eq("department_id", dept.id).in("weekday", openDays));
    await must(supabase.from("department_day_slots").insert(openDays.flatMap((wd) => slots.map((s) => ({ ...base, ...copyRow(s), weekday: wd })))));
  });
  return (
    <div className="rounded-lg border bg-background p-4">
      <div className="flex flex-wrap items-center gap-4">
        <span className="w-28 font-medium text-foreground">{name}</span>
        <label className="flex items-center gap-2 text-sm"><Switch aria-label={`${dept.name} chiuso ${name}`} checked={closed} onCheckedChange={setClosed} />Chiuso</label>
        {!closed && (
          <div className="ml-auto flex flex-wrap gap-2">
            {prevSlots.length > 0 && (
              <Button variant="outline" size="sm" onClick={copyPrev}><Copy className="mr-1 h-4 w-4" />Copia da {prevName}</Button>
            )}
            {slots.length > 0 && openDays.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => { if (confirm(`Sostituire gli ingressi di tutti gli altri giorni aperti con quelli di ${name.toLowerCase()}?`)) copyToAll(); }}>
                <Copy className="mr-1 h-4 w-4" />Copia su tutti i giorni
              </Button>
            )}
          </div>
        )}
      </div>
      {!closed && (
        <div className="mt-3 space-y-2">
          {[...wins.map((w) => ({ id: w.id as string | null, label: w.label })), { id: null, label: "Senza fascia" }].map((w) => {
            const list = slots.filter((x) => x.service_window_id === w.id);
            if (w.id === null && list.length === 0) return null;
            return (
              <div key={w.id ?? "none"} className="rounded-md border border-dashed p-3">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">{w.label}</p>
                {list.map((x) => (
                  <SlotRow key={x.id} x={x} roles={roles} wins={wins} label={`${dept.name} ${name}`}
                    onSave={(v) => run(() => must(supabase.from("department_day_slots").update(v).eq("id", x.id)))}
                    onDelete={() => run(() => must(supabase.from("department_day_slots").delete().eq("id", x.id)))} />
                ))}
                {list.length === 0 && <p className="text-sm text-muted-foreground">Nessun ingresso.</p>}
              </div>
            );
          })}
          {wins.length === 0 && <p className="text-sm text-muted-foreground">Aggiungi le fasce di servizio (pranzo, cena…) al passo 2 per organizzare più turni nella giornata.</p>}
          <NewSlot label={`${dept.name} ${name}`} roles={roles} wins={wins}
            onAdd={(v) => run(() => must(supabase.from("department_day_slots").insert({ ...base, ...v })))} />
        </div>
      )}
    </div>
  );
}

function SlotRow({ x, roles, wins, label, onSave, onDelete }: { x: Slot; roles: Role[]; wins: Win[]; label: string; onSave: (v: NewSlotValue) => void; onDelete: () => void }) {
  const [edit, setEdit] = useState(false);
  if (edit) return <NewSlot label={label} roles={roles} wins={wins} initial={x} submitLabel="Salva"
    onCancel={() => setEdit(false)} onAdd={(v) => { onSave(v); setEdit(false); }} />;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-medium text-foreground">{x.start_time.slice(0, 5)}{x.end_time ? `–${x.end_time.slice(0, 5)}` : ""}</span>
      <span className="text-muted-foreground">· {x.headcount} {x.headcount === 1 ? "persona" : "persone"}</span>
      {x.role_id && <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">{roles.find((r) => r.id === x.role_id)?.name}</span>}
      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Modifica ingresso ${x.start_time.slice(0, 5)}`} onClick={() => setEdit(true)}><Pencil className="h-3.5 w-3.5" /></Button>
      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Rimuovi ingresso ${x.start_time.slice(0, 5)}`} onClick={onDelete}><X className="h-3.5 w-3.5" /></Button>
    </div>
  );
}

type NewSlotValue = { start_time: string; end_time: string | null; headcount: number; role_id: string | null; service_window_id: string | null };

function NewSlot({ label, roles, wins, onAdd, initial, submitLabel, onCancel }: { label: string; roles: Role[]; wins: Win[]; onAdd: (v: NewSlotValue) => void; initial?: Slot; submitLabel?: string; onCancel?: () => void }) {
  const [w, setW] = useState(initial ? initial.service_window_id ?? "" : wins[0]?.id ?? "");
  const [t, setT] = useState(initial?.start_time.slice(0, 5) ?? "12:00");
  const [end, setEnd] = useState(initial?.end_time?.slice(0, 5) ?? "");
  const [n, setN] = useState(initial?.headcount ?? 1);
  const [r, setR] = useState(initial?.role_id ?? "");
  const sel = "h-8 rounded-md border bg-background px-2 text-sm text-foreground";
  return (
    <form className="flex flex-wrap items-center gap-2 pt-1" onSubmit={(e) => { e.preventDefault();
      onAdd({ start_time: t, end_time: end || null, headcount: n, role_id: r || null, service_window_id: w || null }); }}>
      {wins.length > 0 && (
        <select aria-label={`Fascia ${label}`} className={sel} value={w} onChange={(e) => setW(e.target.value)}>
          {wins.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          <option value="">Senza fascia</option>
        </select>
      )}
      <Input aria-label={`Ora ingresso ${label}`} type="time" className="h-8 w-28" value={t} onChange={(e) => setT(e.target.value)} />
      <span className="text-sm text-muted-foreground">fine</span>
      <Input aria-label={`Ora uscita ${label}`} type="time" className="h-8 w-28" value={end} onChange={(e) => setEnd(e.target.value)} />
      <Input aria-label={`Persone ${label}`} type="number" min={1} max={50} className="h-8 w-20" value={n} onChange={(e) => setN(Math.max(1, Number(e.target.value) || 1))} />
      <select aria-label={`Mansione ${label}`} className={sel} value={r} onChange={(e) => setR(e.target.value)}>
        <option value="">Qualsiasi mansione</option>
        {roles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
      {submitLabel
        ? <><Button type="submit" size="sm"><Check className="mr-1 h-4 w-4" />{submitLabel}</Button><Button type="button" size="sm" variant="ghost" onClick={onCancel}>Annulla</Button></>
        : <Button type="submit" size="sm" variant="secondary"><Plus className="mr-1 h-4 w-4" />Ingresso</Button>}
    </form>
  );
}

const ALL_WINDOW_PRESETS = Object.values(PRESET_WINDOWS).flat().filter((p, i, a) => a.findIndex((x) => x.code === p.code) === i);

function WindowsCard({ ctx }: { ctx: Ctx }) {
  const { tenantId, locId, versionId, run, wins } = ctx;
  const missing = ALL_WINDOW_PRESETS.filter((p) => !wins.some((w) => w.code === p.code || slugify(w.label) === p.code));
  const add = (p: (typeof ALL_WINDOW_PRESETS)[number]) => run(async () => {
    const w = await must(supabase.from("service_windows").insert({ tenant_id: tenantId, location_id: locId, code: p.code, label: p.label, sort_order: wins.length }).select("id").single());
    await must(supabase.from("service_window_hours").insert({ tenant_id: tenantId, location_id: locId, config_version_id: versionId, service_window_id: w.id, open_time: p.open, close_time: p.close }));
  });
  return (
    <StepCard title="Fasce di servizio" hint="Le fasce impostate in Struttura operativa. Aggiungi qui quelle mancanti (colazione, aperitivo…); orari modificabili al passo 2.">
      <div className="flex flex-wrap gap-2">
        {wins.map((w) => <span key={w.id} className="rounded-full bg-accent px-3 py-1 text-sm text-accent-foreground">{w.label}</span>)}
        {missing.map((p) => (
          <Button key={p.code} size="sm" variant="outline" onClick={() => add(p)}><Plus className="mr-1 h-3.5 w-3.5" />{p.label} {p.open}–{p.close}</Button>
        ))}
      </div>
    </StepCard>
  );
}
