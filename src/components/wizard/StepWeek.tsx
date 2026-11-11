import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, Plus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { latestVersionId, must } from "@/lib/db";
import { WEEKDAYS } from "@/lib/presets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Tenant } from "@/routes/wizard";
import { StepCard } from "./StepCard";
import { LocationTabs, useLocations, type Loc } from "./LocationTabs";

type Dept = { id: string; name: string };
type Role = { id: string; department_id: string; name: string };
type Slot = { id: string; department_id: string; weekday: number; start_time: string; headcount: number; role_id: string | null };
type Closure = { department_id: string; weekday: number };
type RunFn = (f: () => Promise<unknown>) => Promise<void>;
type Ctx = { tenantId: string; locId: string; versionId: string; run: RunFn };

export function StepWeek({ tenant, onDone }: { tenant: Tenant; onDone: () => void }) {
  const locs = useLocations(tenant.id).data ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const loc = locs.find((l) => l.id === sel) ?? locs[0];
  return (
    <div className="space-y-6">
      <StepCard title="Settimana tipo" hint="Per ogni reparto e giorno: chiusura oppure gli ingressi previsti (ora, quante persone, mansione).">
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
      const [depts, roles, slots, closures] = await Promise.all([
        must(supabase.from("departments").select("id,name").eq("location_id", loc.id).order("name")),
        must(supabase.from("roles").select("id,department_id,name").eq("location_id", loc.id).order("name")),
        must(supabase.from("department_day_slots").select("id,department_id,weekday,start_time,headcount,role_id").eq("config_version_id", versionId).order("start_time")),
        must(supabase.from("department_day_closures").select("department_id,weekday").eq("config_version_id", versionId)),
      ]);
      return { versionId, depts: depts as Dept[], roles: roles as Role[], slots: slots as Slot[], closures: closures as Closure[] };
    },
  });
  const run: RunFn = async (f) => { try { await f(); await qc.invalidateQueries({ queryKey: key }); } catch (e) { toast.error((e as Error).message); } };
  if (!q.data) return <p className="text-muted-foreground">Caricamento…</p>;
  const { versionId, depts, roles, slots, closures } = q.data;
  if (depts.length === 0) return <p className="text-muted-foreground">Attiva almeno un gruppo di lavoro al passo 2 per questo locale.</p>;
  const ctx: Ctx = { tenantId, locId: loc.id, versionId, run };

  const closeAll = (wd: number, closed: boolean) => run(async () => {
    if (closed) await must(supabase.from("department_day_closures").upsert(depts.map((d) => ({ tenant_id: tenantId, location_id: loc.id, config_version_id: versionId, department_id: d.id, weekday: wd })), { onConflict: "config_version_id,department_id,weekday" }));
    else await must(supabase.from("department_day_closures").delete().eq("config_version_id", versionId).eq("weekday", wd));
  });

  return (
    <>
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
        <StepCard key={d.id} title={`${d.name} · ${loc.name}`}>
          <div className="space-y-3">
            {WEEKDAYS.map((name, i) => (
              <DayRow key={i} ctx={ctx} dept={d} weekday={i + 1} name={name}
                roles={roles.filter((r) => r.department_id === d.id)}
                slots={slots.filter((s) => s.department_id === d.id && s.weekday === i + 1)}
                {...prevDay(slots.filter((s) => s.department_id === d.id), i + 1)}
                openDays={WEEKDAYS.map((_, j) => j + 1).filter((wd) => wd !== i + 1 && !closures.some((c) => c.department_id === d.id && c.weekday === wd))}
                closed={closures.some((c) => c.department_id === d.id && c.weekday === i + 1)} />
            ))}
          </div>
        </StepCard>
      ))}
    </>
  );
}

/** Il giorno precedente più vicino che ha ingressi (salta giorni chiusi o vuoti). */
function prevDay(deptSlots: Slot[], weekday: number): { prevSlots: Slot[]; prevName: string } {
  for (let wd = weekday - 1; wd >= 1; wd--) {
    const list = deptSlots.filter((s) => s.weekday === wd);
    if (list.length) return { prevSlots: list, prevName: (WEEKDAYS[wd - 1] ?? "").toLowerCase() };
  }
  return { prevSlots: [], prevName: "" };
}

function DayRow({ ctx, dept, weekday, name, roles, slots, prevSlots, prevName, openDays, closed }: { ctx: Ctx; dept: Dept; weekday: number; name: string; roles: Role[]; slots: Slot[]; prevSlots: Slot[]; prevName: string; openDays: number[]; closed: boolean }) {
  const { tenantId, locId, versionId, run } = ctx;
  const base = { tenant_id: tenantId, location_id: locId, config_version_id: versionId, department_id: dept.id, weekday };
  const setClosed = (c: boolean) => run(() => c
    ? must(supabase.from("department_day_closures").insert(base))
    : must(supabase.from("department_day_closures").delete().eq("config_version_id", versionId).eq("department_id", dept.id).eq("weekday", weekday)));
  const copyPrev = () => run(async () => {
    await must(supabase.from("department_day_slots").delete().eq("config_version_id", versionId).eq("department_id", dept.id).eq("weekday", weekday));
    if (prevSlots.length) await must(supabase.from("department_day_slots").insert(prevSlots.map((s) => ({ ...base, start_time: s.start_time, headcount: s.headcount, role_id: s.role_id }))));
  });
  const copyToAll = () => run(async () => {
    if (!openDays.length) return;
    await must(supabase.from("department_day_slots").delete().eq("config_version_id", versionId).eq("department_id", dept.id).in("weekday", openDays));
    await must(supabase.from("department_day_slots").insert(openDays.flatMap((wd) => slots.map((s) => ({ ...base, weekday: wd, start_time: s.start_time, headcount: s.headcount, role_id: s.role_id })))));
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
          {slots.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium text-foreground">{s.start_time.slice(0, 5)}</span>
              <span className="text-muted-foreground">· {s.headcount} {s.headcount === 1 ? "persona" : "persone"}</span>
              {s.role_id && <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">{roles.find((r) => r.id === s.role_id)?.name}</span>}
              <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Rimuovi ingresso ${s.start_time.slice(0, 5)}`}
                onClick={() => run(() => must(supabase.from("department_day_slots").delete().eq("id", s.id)))}><X className="h-3.5 w-3.5" /></Button>
            </div>
          ))}
          {slots.length === 0 && <p className="text-sm text-muted-foreground">Nessun ingresso previsto.</p>}
          <NewSlot label={`${dept.name} ${name}`} roles={roles} onAdd={(t, n, r) => run(() => must(supabase.from("department_day_slots").insert({ ...base, start_time: t, headcount: n, role_id: r })))} />
        </div>
      )}
    </div>
  );
}

function NewSlot({ label, roles, onAdd }: { label: string; roles: Role[]; onAdd: (t: string, n: number, r: string | null) => void }) {
  const [t, setT] = useState("12:00");
  const [n, setN] = useState(1);
  const [r, setR] = useState("");
  return (
    <form className="flex flex-wrap items-center gap-2 pt-1" onSubmit={(e) => { e.preventDefault(); onAdd(t, n, r || null); }}>
      <Input aria-label={`Ora ingresso ${label}`} type="time" className="h-8 w-28" value={t} onChange={(e) => setT(e.target.value)} />
      <Input aria-label={`Persone ${label}`} type="number" min={1} max={50} className="h-8 w-20" value={n} onChange={(e) => setN(Math.max(1, Number(e.target.value) || 1))} />
      <select aria-label={`Mansione ${label}`} className="h-8 rounded-md border bg-background px-2 text-sm text-foreground" value={r} onChange={(e) => setR(e.target.value)}>
        <option value="">Qualsiasi mansione</option>
        {roles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
      <Button type="submit" size="sm" variant="secondary"><Plus className="mr-1 h-4 w-4" />Ingresso</Button>
    </form>
  );
}
