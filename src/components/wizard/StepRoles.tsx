import { ChevronDown, ChevronUp } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { latestVersionId, must } from "@/lib/db";
import { OFFSET_MAX, OFFSET_MIN, OFFSET_STEP, PRESET_ROLES, START_OFFSET_MAX, START_OFFSET_MIN, slugify, type WorkGroupCode } from "@/lib/presets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { Tenant } from "@/routes/wizard";
import { StepCard } from "./StepCard";
import { LocationTabs, useLocations, type Loc } from "./LocationTabs";

type Dept = { id: string; name: string; work_groups: { code: string } | null };
type Role = { id: string; department_id: string; code: string; name: string; is_critical: boolean; is_heavy: boolean; sort_order: number };
type Off = { id: string; role_id: string; end_offset_min: number; start_offset_min: number };
type Patch = { end_offset_min?: number; start_offset_min?: number };
type RunFn = (f: () => Promise<unknown>) => Promise<void>;

export function StepRoles({ tenant, onDone }: { tenant: Tenant; onDone: () => void }) {
  const locs = useLocations(tenant.id).data ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const loc = locs.find((l) => l.id === sel) ?? locs[0];
  return (
    <div className="space-y-6">
      <StepCard title="Mansioni e deflusso" hint="Per ogni gruppo di lavoro: le mansioni e a che ora entrano rispetto all'apertura della fascia ed escono rispetto alla chiusura.">
        <LocationTabs locs={locs} value={loc?.id ?? null} onChange={setSel} />
      </StepCard>
      {loc && <LocationRoles key={loc.id} tenantId={tenant.id} loc={loc} />}
      <div className="flex justify-end"><Button onClick={onDone}>Salva e continua</Button></div>
    </div>
  );
}

function LocationRoles({ tenantId, loc }: { tenantId: string; loc: Loc }) {
  const qc = useQueryClient();
  const key = ["roles", loc.id];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const versionId = await latestVersionId(loc.id);
      const [depts, roles, offs] = await Promise.all([
        must(supabase.from("departments").select("id,name,work_groups(code)").eq("location_id", loc.id)),
        must(supabase.from("roles").select("id,department_id,code,name,is_critical,is_heavy,sort_order").eq("location_id", loc.id).is("archived_at", null).order("sort_order").order("name")),
        must(supabase.from("role_offsets").select("id,role_id,end_offset_min,start_offset_min").eq("config_version_id", versionId).is("area_id", null)),
      ]);
      return { versionId, depts: depts as unknown as Dept[], roles: roles as Role[], offs: offs as Off[] };
    },
  });
  const run: RunFn = async (f) => { try { await f(); await qc.invalidateQueries({ queryKey: key }); } catch (e) { toast.error((e as Error).message); } };
  if (!q.data) return <p className="text-muted-foreground">Caricamento…</p>;
  const { versionId, depts, roles, offs } = q.data;
  if (depts.length === 0) return <p className="text-muted-foreground">Attiva almeno un gruppo di lavoro al passo 2 per questo locale.</p>;

  async function setOffset(roleId: string, patch: Patch) {
    const existing = offs.find((o) => o.role_id === roleId);
    if (existing) await must(supabase.from("role_offsets").update(patch).eq("id", existing.id));
    else await must(supabase.from("role_offsets").insert({ tenant_id: tenantId, location_id: loc.id, config_version_id: versionId, role_id: roleId, end_offset_min: 0, ...patch }));
  }
  async function addRole(deptId: string, code: string, name: string, offset: number, start: number, critical = false, heavy = false) {
    const r = await must(supabase.from("roles").insert({ tenant_id: tenantId, location_id: loc.id, department_id: deptId, code, name, is_critical: critical, is_heavy: heavy, sort_order: (roles.filter((x) => x.department_id === deptId).length + 1) * 10 }).select("id").single());
    await setOffset(r.id, { end_offset_min: offset, start_offset_min: start });
  }

  async function reorder(list: Role[], from: number, to: number) {
    const next = [...list]; const [m] = next.splice(from, 1); next.splice(to, 0, m!);
    await Promise.all(next.map((r, i) => must(supabase.from("roles").update({ sort_order: (i + 1) * 10 }).eq("id", r.id))));
  }

  return (
    <>
      {depts.map((d) => {
        const list = roles.filter((r) => r.department_id === d.id);
        const preset = PRESET_ROLES[(d.work_groups?.code ?? "") as WorkGroupCode] ?? [];
        return (
          <StepCard key={d.id} title={`${d.name} · ${loc.name}`}>
            {list.length === 0 && preset.length > 0 && (
              <Button variant="secondary" className="mb-4" onClick={() => run(async () => { for (const p of preset) await addRole(d.id, p.code, p.name, p.offset, p.start, p.critical, p.heavy); })}>
                Usa il preset ({preset.map((p) => p.name).join(", ")})
              </Button>
            )}
            <div className="space-y-3">
              {list.length > 1 && <p className="text-xs text-muted-foreground">Usa le frecce per scegliere l'ordine in cui le mansioni compaiono in planning, stampe e report.</p>}
              {list.map((r, i) => (
                <div key={r.id} className="flex items-stretch gap-2">
                <div className="flex flex-col justify-center gap-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" disabled={i === 0} aria-label={`Sposta su ${r.name}`} onClick={() => run(() => reorder(list, i, i - 1))}><ChevronUp className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" disabled={i === list.length - 1} aria-label={`Sposta giù ${r.name}`} onClick={() => run(() => reorder(list, i, i + 1))}><ChevronDown className="h-4 w-4" /></Button>
                </div>
                <div className="flex-1"><RoleRow role={r} offset={offs.find((o) => o.role_id === r.id)?.end_offset_min ?? 0} start={offs.find((o) => o.role_id === r.id)?.start_offset_min ?? 0} run={run} setOffset={setOffset} /></div>
                </div>
              ))}
            </div>
            <NewRole onAdd={(name) => run(() => addRole(d.id, slugify(name), name, 0, 0))} />
          </StepCard>
        );
      })}
    </>
  );
}

function RoleRow({ role, offset, start, run, setOffset }: { role: Role; offset: number; start: number; run: RunFn; setOffset: (id: string, p: Patch) => Promise<void> }) {
  const [v, setV] = useState(offset);
  const [s, setS] = useState(start);
  const label = v === 0 ? "alla chiusura" : v < 0 ? `${-v} min prima` : `${v} min dopo`;
  const sLabel = s === 0 ? "all'apertura" : s < 0 ? `${-s} min prima dell'apertura` : `${s} min dopo l'apertura`;
  return (
    <div className="grid items-center gap-4 rounded-lg border bg-background p-4 md:grid-cols-[180px_1fr_auto_auto_auto]">
      <span className="font-medium text-foreground">{role.name}</span>
      <div className="space-y-3">
        <div>
          <Slider aria-label={`Inizio turno ${role.name}`} min={START_OFFSET_MIN} max={START_OFFSET_MAX} step={OFFSET_STEP} value={[s]}
            onValueChange={([x]) => setS(x ?? 0)} onValueCommit={([x]) => run(() => setOffset(role.id, { start_offset_min: x ?? 0 }))} />
          <p className="mt-1 text-xs text-muted-foreground">Ingresso: {sLabel}</p>
        </div>
        <div>
        <Slider aria-label={`Fine turno ${role.name}`} min={OFFSET_MIN} max={OFFSET_MAX} step={OFFSET_STEP} value={[v]}
          onValueChange={([x]) => setV(x ?? 0)} onValueCommit={([x]) => run(() => setOffset(role.id, { end_offset_min: x ?? 0 }))} />
        <p className="mt-1 text-xs text-muted-foreground">Fine turno: {label}</p>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm"><Switch checked={role.is_critical}
        onCheckedChange={(c) => run(() => must(supabase.from("roles").update({ is_critical: c }).eq("id", role.id)))} />Critica</label>
      <label className="flex items-center gap-2 text-sm"><Switch checked={role.is_heavy}
        onCheckedChange={(c) => run(() => must(supabase.from("roles").update({ is_heavy: c }).eq("id", role.id)))} />Pesante</label>
      <Button variant="ghost" size="icon" aria-label={`Elimina ${role.name}`} onClick={() => { if (confirm(`Eliminare la mansione ${role.name}? Verrà tolta anche dalle schede delle persone.`)) run(async () => { const { error } = await supabase.rpc("delete_role", { p_role: role.id }); if (error) throw error; }); }}><X className="h-4 w-4" /></Button>
    </div>
  );
}

function NewRole({ onAdd }: { onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onAdd(name.trim()); setName(""); } }}>
      <Input aria-label="Nuova mansione" placeholder="Nuova mansione" className="max-w-xs" value={name} onChange={(e) => setName(e.target.value)} />
      <Button type="submit" variant="secondary"><Plus className="mr-1 h-4 w-4" />Aggiungi</Button>
    </form>
  );
}
