import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Moon, Plus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { latestVersionId, must } from "@/lib/db";
import { PRESET_AREAS, PRESET_WINDOWS, PRESET_WORK_GROUPS, crossesMidnight, slugify, type WorkGroupCode } from "@/lib/presets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Tenant } from "@/routes/wizard";
import { StepCard } from "./StepCard";
import { TemplatesCard } from "./TemplatesCard";
import { RulesCard } from "./RulesCard";
import { LocationTabs, useLocations, type Loc } from "./LocationTabs";

type WG = { id: string; code: string; name: string };
type Dept = { id: string; work_group_id: string; name: string };
type Area = { id: string; department_id: string; name: string };
type Win = { id: string; code: string; label: string; sort_order: number };
type Hours = { service_window_id: string; open_time: string; close_time: string };

export function StepStructure({ tenant, onDone }: { tenant: Tenant; onDone: () => void }) {
  const locsQ = useLocations(tenant.id);
  const locs = locsQ.data ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const loc = locs.find((l) => l.id === sel) ?? locs[0];
  const wgQ = useQuery({
    queryKey: ["work_groups", tenant.id],
    queryFn: () => must(supabase.from("work_groups").select("id,code,name").eq("tenant_id", tenant.id).order("sort_order")) as Promise<WG[]>,
  });
  return (
    <div className="space-y-6">
      <StepCard title="Struttura operativa" hint="Per ogni locale: gruppi di lavoro attivi, aree operative e fasce di servizio.">
        <LocationTabs locs={locs} value={loc?.id ?? null} onChange={setSel} />
      </StepCard>
      {loc && <TemplatesCard tenantId={tenant.id} loc={loc} />}
      {loc && wgQ.data && <LocationStructure key={loc.id} tenantId={tenant.id} loc={loc} wgs={wgQ.data} />}
      {loc && <RulesCard key={`r-${loc.id}`} loc={loc} />}
      <div className="flex justify-end"><Button onClick={onDone}>Salva e continua</Button></div>
    </div>
  );
}

function LocationStructure({ tenantId, loc, wgs }: { tenantId: string; loc: Loc; wgs: WG[] }) {
  const qc = useQueryClient();
  const key = ["structure", loc.id];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [depts, areas, wins] = await Promise.all([
        must(supabase.from("departments").select("id,work_group_id,name").eq("location_id", loc.id)),
        must(supabase.from("operational_areas").select("id,department_id,name").eq("location_id", loc.id).order("name")),
        must(supabase.from("service_windows").select("id,code,label,sort_order").eq("location_id", loc.id).order("sort_order")),
      ]);
      const versionId = await latestVersionId(loc.id);
      const hours = await must(supabase.from("service_window_hours").select("service_window_id,open_time,close_time").eq("config_version_id", versionId));
      return { depts: depts as Dept[], areas: areas as Area[], wins: wins as Win[], hours: hours as Hours[], versionId };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const run = async (f: () => Promise<unknown>) => { try { await f(); await refresh(); } catch (e) { toast.error((e as Error).message); } };

  if (!q.data) return <p className="text-muted-foreground">Caricamento…</p>;
  const { depts, areas, wins, hours, versionId } = q.data;

  async function enableWg(wg: WG) {
    const d = await must(supabase.from("departments").insert({ tenant_id: tenantId, location_id: loc.id, work_group_id: wg.id, name: wg.name }).select("id").single());
    const preset = PRESET_AREAS[wg.code as WorkGroupCode] ?? [];
    if (preset.length) await must(supabase.from("operational_areas").insert(preset.map((name) => ({ tenant_id: tenantId, location_id: loc.id, department_id: d.id, name }))));
  }
  const toggle = (wg: WG, on: boolean) => run(async () => {
    if (on) await enableWg(wg);
    else { const d = depts.find((x) => x.work_group_id === wg.id); if (d) await must(supabase.from("departments").delete().eq("id", d.id)); }
  });
  const applyWgPreset = () => run(async () => {
    for (const code of PRESET_WORK_GROUPS[loc.kind]) {
      const wg = wgs.find((w) => w.code === code);
      if (wg && !depts.some((d) => d.work_group_id === wg.id)) await enableWg(wg);
    }
  });
  const applyWinPreset = () => run(async () => {
    const missing = PRESET_WINDOWS[loc.kind].filter((p) => !wins.some((w) => w.code === p.code));
    for (const [i, p] of missing.entries()) {
      const w = await must(supabase.from("service_windows").insert({ tenant_id: tenantId, location_id: loc.id, code: p.code, label: p.label, sort_order: wins.length + i }).select("id").single());
      await must(supabase.from("service_window_hours").insert({ tenant_id: tenantId, location_id: loc.id, config_version_id: versionId, service_window_id: w.id, open_time: p.open, close_time: p.close }));
    }
  });

  return (
    <>
      <StepCard title={`Gruppi di lavoro · ${loc.name}`} hint="Attiva i gruppi presenti in questo locale. Il responsabile di un gruppo lo gestisce su tutti i locali.">
        {depts.length === 0 && <Button variant="secondary" className="mb-4" onClick={applyWgPreset}>Usa il preset per questa tipologia</Button>}
        <div className="grid gap-4 md:grid-cols-2">
          {wgs.map((wg) => {
            const dept = depts.find((d) => d.work_group_id === wg.id);
            return (
              <div key={wg.id} className="rounded-lg border bg-background p-4">
                <div className="flex items-center justify-between">
                  <label htmlFor={`wg-${wg.id}`} className="font-semibold text-foreground">{wg.name}</label>
                  <Switch id={`wg-${wg.id}`} checked={!!dept} onCheckedChange={(v) => toggle(wg, v)} />
                </div>
                {dept && <Areas tenantId={tenantId} locId={loc.id} dept={dept} areas={areas.filter((a) => a.department_id === dept.id)} run={run} />}
              </div>
            );
          })}
        </div>
      </StepCard>

      <StepCard title={`Fasce di servizio · ${loc.name}`} hint="La chiusura può superare la mezzanotte: 01:30 appartiene al giorno operativo precedente.">
        {wins.length === 0 && <Button variant="secondary" className="mb-4" onClick={applyWinPreset}>Usa il preset per questa tipologia</Button>}
        <div className="space-y-2">
          {wins.map((w) => (
            <WindowRow key={w.id} w={w} h={hours.find((h) => h.service_window_id === w.id)} tenantId={tenantId} locId={loc.id} versionId={versionId} run={run} />
          ))}
        </div>
        <NewWindow tenantId={tenantId} locId={loc.id} versionId={versionId} order={wins.length} run={run} />
      </StepCard>
    </>
  );
}

function Areas({ tenantId, locId, dept, areas, run }: { tenantId: string; locId: string; dept: Dept; areas: Area[]; run: (f: () => Promise<unknown>) => Promise<void> }) {
  const [name, setName] = useState("");
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Aree operative</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {areas.map((a) => (
          <span key={a.id} className="inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-sm text-accent-foreground">
            {a.name}
            <button aria-label={`Rimuovi ${a.name}`} onClick={() => run(() => must(supabase.from("operational_areas").delete().eq("id", a.id)))}><X className="h-3 w-3" /></button>
          </span>
        ))}
      </div>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return;
        run(() => must(supabase.from("operational_areas").insert({ tenant_id: tenantId, location_id: locId, department_id: dept.id, name: name.trim() }))); setName(""); }}>
        <Input aria-label={`Nuova area ${dept.name}`} placeholder="Nuova area" value={name} onChange={(e) => setName(e.target.value)} className="h-8" />
        <Button type="submit" size="sm" variant="secondary"><Plus className="h-4 w-4" /></Button>
      </form>
    </div>
  );
}

type RunFn = (f: () => Promise<unknown>) => Promise<void>;

function WindowRow({ w, h, tenantId, locId, versionId, run }: { w: Win; h: Hours | undefined; tenantId: string; locId: string; versionId: string; run: RunFn }) {
  const [open, setOpen] = useState(h?.open_time.slice(0, 5) ?? "12:00");
  const [close, setClose] = useState(h?.close_time.slice(0, 5) ?? "15:00");
  const save = (o: string, c: string) => run(() => must(supabase.from("service_window_hours").upsert(
    { tenant_id: tenantId, location_id: locId, config_version_id: versionId, service_window_id: w.id, open_time: o, close_time: c },
    { onConflict: "config_version_id,service_window_id" })));
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-background px-4 py-2">
      <span className="w-28 font-medium text-foreground">{w.label}</span>
      <Input aria-label={`Apertura ${w.label}`} type="time" className="w-32" value={open} onChange={(e) => setOpen(e.target.value)} onBlur={() => save(open, close)} />
      <span className="text-muted-foreground">→</span>
      <Input aria-label={`Chiusura ${w.label}`} type="time" className="w-32" value={close} onChange={(e) => setClose(e.target.value)} onBlur={() => save(open, close)} />
      {crossesMidnight(open, close) && <span className="inline-flex items-center gap-1 text-xs text-primary"><Moon className="h-3.5 w-3.5" />oltre mezzanotte</span>}
      <Button variant="ghost" size="icon" className="ml-auto" aria-label={`Elimina ${w.label}`} onClick={() => run(() => must(supabase.from("service_windows").delete().eq("id", w.id)))}><X className="h-4 w-4" /></Button>
    </div>
  );
}

function NewWindow({ tenantId, locId, versionId, order, run }: { tenantId: string; locId: string; versionId: string; order: number; run: RunFn }) {
  const [label, setLabel] = useState("");
  const [open, setOpen] = useState("18:00");
  const [close, setClose] = useState("20:00");
  return (
    <form className="mt-3 flex flex-wrap items-center gap-3" onSubmit={(e) => { e.preventDefault(); if (!label.trim()) return;
      run(async () => {
        const w = await must(supabase.from("service_windows").insert({ tenant_id: tenantId, location_id: locId, code: slugify(label), label: label.trim(), sort_order: order }).select("id").single());
        await must(supabase.from("service_window_hours").insert({ tenant_id: tenantId, location_id: locId, config_version_id: versionId, service_window_id: w.id, open_time: open, close_time: close }));
      }); setLabel(""); }}>
      <Input aria-label="Nuova fascia" placeholder="Nuova fascia" className="w-40" value={label} onChange={(e) => setLabel(e.target.value)} />
      <Input aria-label="Apertura nuova fascia" type="time" className="w-32" value={open} onChange={(e) => setOpen(e.target.value)} />
      <Input aria-label="Chiusura nuova fascia" type="time" className="w-32" value={close} onChange={(e) => setClose(e.target.value)} />
      <Button type="submit" variant="secondary"><Plus className="mr-1 h-4 w-4" />Aggiungi fascia</Button>
    </form>
  );
}
