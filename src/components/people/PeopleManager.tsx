import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { CONTRACT_KINDS, vacationYear } from "@/lib/presets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StepCard } from "@/components/wizard/StepCard";
import { cn } from "@/lib/utils";

type Emp = { id: string; full_name: string; active: boolean; contract_profile_id: string };
type Loc = { id: string; name: string };
type Role = { id: string; name: string; location_id: string; departments: { name: string } | null };
type CP = { id: string; name: string };
type Link = { employee_id: string; location_id?: string; role_id?: string };
type Ledger = { employee_id: string; leave_kind: string; amount_centihours: number };
type ContractKind = (typeof CONTRACT_KINDS)[number]["value"];

const fmtH = (c: number) => (c / 100).toLocaleString("it-IT", { maximumFractionDigits: 2 });

export function PeopleManager({ tenantId, vacationStartMonth }: { tenantId: string; vacationStartMonth: number }) {
  const qc = useQueryClient();
  const key = ["people", tenantId];
  const year = vacationYear(vacationStartMonth);
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [emps, locs, roles, cps, el, er, led] = await Promise.all([
        must(supabase.from("employees").select("id,full_name,active,contract_profile_id").eq("tenant_id", tenantId).order("full_name")),
        must(supabase.from("locations").select("id,name").eq("tenant_id", tenantId).order("created_at")),
        must(supabase.from("roles").select("id,name,location_id,departments(name)").eq("tenant_id", tenantId).order("name")),
        must(supabase.from("contract_profiles").select("id,name").eq("tenant_id", tenantId).order("name")),
        must(supabase.from("employee_locations").select("employee_id,location_id").eq("tenant_id", tenantId)),
        must(supabase.from("employee_roles").select("employee_id,role_id").eq("tenant_id", tenantId)),
        must(supabase.from("leave_ledger").select("employee_id,leave_kind,amount_centihours").eq("tenant_id", tenantId).eq("vacation_year", year)),
      ]);
      return { emps: emps as Emp[], locs: locs as Loc[], roles: roles as unknown as Role[], cps: cps as CP[], el: el as Link[], er: er as Link[], led: led as Ledger[] };
    },
  });
  const run = async (f: () => Promise<unknown>) => { try { await f(); await qc.invalidateQueries({ queryKey: key }); } catch (e) { toast.error((e as Error).message); } };
  if (!q.data) return <p className="text-muted-foreground">Caricamento…</p>;
  const d = q.data;
  if (d.cps.length === 0) return <p className="text-muted-foreground">Crea almeno un profilo contrattuale al passo 4.</p>;

  const toggleLoc = (e: Emp, locId: string, on: boolean) => run(async () => {
    if (on) await must(supabase.from("employee_locations").insert({ tenant_id: tenantId, employee_id: e.id, location_id: locId }));
    else {
      const ids = d.roles.filter((r) => r.location_id === locId).map((r) => r.id);
      if (ids.length) await must(supabase.from("employee_roles").delete().eq("employee_id", e.id).in("role_id", ids));
      await must(supabase.from("employee_locations").delete().eq("employee_id", e.id).eq("location_id", locId));
    }
  });
  const toggleRole = (e: Emp, r: Role, on: boolean) => run(async () => {
    if (on) {
      if (!d.el.some((x) => x.employee_id === e.id && x.location_id === r.location_id))
        await must(supabase.from("employee_locations").insert({ tenant_id: tenantId, employee_id: e.id, location_id: r.location_id }));
      await must(supabase.from("employee_roles").insert({ tenant_id: tenantId, employee_id: e.id, role_id: r.id }));
    } else await must(supabase.from("employee_roles").delete().eq("employee_id", e.id).eq("role_id", r.id));
  });

  return (
    <div className="space-y-6">
      <NewPerson tenantId={tenantId} year={year} cps={d.cps} locs={d.locs} run={run} />
      {d.emps.length === 0 && <p className="text-muted-foreground">Nessuna persona ancora.</p>}
      {d.emps.map((e) => {
        const bal = (k: string) => d.led.filter((l) => l.employee_id === e.id && l.leave_kind === k).reduce((s, l) => s + l.amount_centihours, 0);
        return (
          <div key={e.id} className={cn("rounded-xl border bg-card p-5 shadow-sm", !e.active && "opacity-60")}>
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-display text-xl text-foreground">{e.full_name}</h3>
              <select aria-label={`Profilo ${e.full_name}`} className="h-8 rounded-md border bg-background px-2 text-sm" value={e.contract_profile_id}
                onChange={(ev) => run(() => must(supabase.from("employees").update({ contract_profile_id: ev.target.value }).eq("id", e.id)))}>
                {d.cps.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <span className="text-sm text-muted-foreground">Ferie {year}: <b className="text-foreground">{fmtH(bal("ferie"))} h</b> · Permessi: <b className="text-foreground">{fmtH(bal("permesso"))} h</b></span>
              <label className="ml-auto flex items-center gap-2 text-sm">Attivo<Switch checked={e.active} onCheckedChange={(v) => run(() => must(supabase.from("employees").update({ active: v }).eq("id", e.id)))} /></label>
            </div>
            <div className="mt-4 space-y-3">
              {d.locs.map((l) => {
                const inLoc = d.el.some((x) => x.employee_id === e.id && x.location_id === l.id);
                const roles = d.roles.filter((r) => r.location_id === l.id);
                return (
                  <div key={l.id}>
                    <label className="flex items-center gap-2 text-sm font-semibold text-foreground"><Switch checked={inLoc} onCheckedChange={(v) => toggleLoc(e, l.id, v)} />{l.name}</label>
                    {inLoc && (
                      <div className="mt-2 flex flex-wrap gap-2 pl-11">
                        {roles.length === 0 && <span className="text-xs text-muted-foreground">Nessuna mansione definita al passo 3.</span>}
                        {roles.map((r) => {
                          const on = d.er.some((x) => x.employee_id === e.id && x.role_id === r.id);
                          return (
                            <button key={r.id} aria-pressed={on} onClick={() => toggleRole(e, r, !on)}
                              className={cn("rounded-full border px-3 py-1 text-sm", on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}>
                              {r.departments?.name} · {r.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function NewPerson({ tenantId, year, cps, locs, run }: { tenantId: string; year: number; cps: CP[]; locs: Loc[]; run: (f: () => Promise<unknown>) => Promise<void> }) {
  const [name, setName] = useState("");
  const [cp, setCp] = useState(cps[0]?.id ?? "");
  const [kind, setKind] = useState<ContractKind>("tempo_pieno");
  const [weekly, setWeekly] = useState("40");
  const [ferie, setFerie] = useState("");
  const [perm, setPerm] = useState("");
  const [loc, setLoc] = useState(locs[0]?.id ?? "");
  const c = (v: string) => Math.round(Number(v.replace(",", ".") || 0) * 100);
  return (
    <StepCard title="Nuova persona" hint="Dati contrattuali e saldi iniziali sono visibili solo ai manager. Le mansioni si assegnano dopo, sulla scheda della persona.">
      <form className="grid gap-3 md:grid-cols-3" onSubmit={(ev) => { ev.preventDefault(); if (!name.trim() || !cp) return;
        run(async () => {
          const e = await must(supabase.from("employees").insert({ tenant_id: tenantId, full_name: name.trim(), contract_profile_id: cp }).select("id").single());
          const today = new Date().toISOString().slice(0, 10);
          await must(supabase.from("employment_contracts").insert({ tenant_id: tenantId, employee_id: e.id, kind, weekly_contract_minutes: weekly ? Math.round(Number(weekly.replace(",", ".")) * 60) : null, valid_period: `[${today},)` }));
          if (loc) await must(supabase.from("employee_locations").insert({ tenant_id: tenantId, employee_id: e.id, location_id: loc }));
          const led = [["ferie", c(ferie)], ["permesso", c(perm)]].filter(([, v]) => (v as number) > 0)
            .map(([k, v]) => ({ tenant_id: tenantId, employee_id: e.id, leave_kind: k as "ferie" | "permesso", vacation_year: year, kind: "carry_over" as const, amount_centihours: v as number, note: "Saldo iniziale" }));
          if (led.length) await must(supabase.from("leave_ledger").insert(led));
        }); setName(""); setFerie(""); setPerm(""); }}>
        <Input aria-label="Nome e cognome" placeholder="Nome e cognome" value={name} onChange={(e) => setName(e.target.value)} />
        <select aria-label="Profilo contrattuale" className="h-9 rounded-md border bg-background px-2 text-sm" value={cp} onChange={(e) => setCp(e.target.value)}>
          {cps.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <select aria-label="Tipo di contratto" className="h-9 rounded-md border bg-background px-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value as ContractKind)}>
          {CONTRACT_KINDS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
        </select>
        <select aria-label="Locale principale" className="h-9 rounded-md border bg-background px-2 text-sm" value={loc} onChange={(e) => setLoc(e.target.value)}>
          {locs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <Input aria-label="Ore settimanali" placeholder="Ore settimanali" inputMode="decimal" value={weekly} onChange={(e) => setWeekly(e.target.value)} />
        <div className="flex gap-2">
          <Input aria-label="Saldo ferie iniziale (ore)" placeholder="Ferie residue h" inputMode="decimal" value={ferie} onChange={(e) => setFerie(e.target.value)} />
          <Input aria-label="Saldo permessi iniziale (ore)" placeholder="Permessi h" inputMode="decimal" value={perm} onChange={(e) => setPerm(e.target.value)} />
        </div>
        <Button type="submit" className="md:col-span-3 md:justify-self-start"><Plus className="mr-1 h-4 w-4" />Aggiungi persona</Button>
      </form>
    </StepCard>
  );
}
