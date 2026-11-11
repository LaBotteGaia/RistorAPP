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
type CP = { id: string; name: string; code: string; max_weekly_minutes: number | null };
type Contract = { employee_id: string; kind: string; weekly_contract_minutes: number | null };
type Link = { employee_id: string; location_id?: string; role_id?: string; is_primary?: boolean };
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
      const [emps, locs, roles, cps, el, er, led, ct] = await Promise.all([
        must(supabase.from("employees").select("id,full_name,active,contract_profile_id").eq("tenant_id", tenantId).order("full_name")),
        must(supabase.from("locations").select("id,name").eq("tenant_id", tenantId).order("created_at")),
        must(supabase.from("roles").select("id,name,location_id,departments(name)").eq("tenant_id", tenantId).order("name")),
        must(supabase.from("contract_profiles").select("id,name,code,max_weekly_minutes").eq("tenant_id", tenantId).order("name")),
        must(supabase.from("employee_locations").select("employee_id,location_id").eq("tenant_id", tenantId)),
        must(supabase.from("employee_roles").select("employee_id,role_id,is_primary").eq("tenant_id", tenantId)),
        must(supabase.from("leave_ledger").select("employee_id,leave_kind,amount_centihours").eq("tenant_id", tenantId).eq("vacation_year", year)),
        must(supabase.from("employment_contracts").select("employee_id,kind,weekly_contract_minutes").eq("tenant_id", tenantId)),
      ]);
      return { emps: emps as Emp[], locs: locs as Loc[], roles: roles as unknown as Role[], cps: cps as CP[], el: el as Link[], er: er as Link[], led: led as Ledger[], ct: ct as Contract[] };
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
      await must(supabase.from("employee_roles").insert({ tenant_id: tenantId, employee_id: e.id, role_id: r.id, is_primary: !d.er.some((x) => x.employee_id === e.id) }));
    } else await must(supabase.from("employee_roles").delete().eq("employee_id", e.id).eq("role_id", r.id));
  });

  const setPrimary = (e: Emp, roleId: string) => run(async () => {
    await must(supabase.from("employee_roles").update({ is_primary: false }).eq("employee_id", e.id));
    if (roleId) await must(supabase.from("employee_roles").update({ is_primary: true }).eq("employee_id", e.id).eq("role_id", roleId));
  });

  return (
    <div className="space-y-6">
      <NewPerson tenantId={tenantId} year={year} cps={d.cps} locs={d.locs} roles={d.roles} run={run} />
      {d.emps.length === 0 && <p className="text-muted-foreground">Nessuna persona ancora.</p>}
      {d.emps.map((e) => {
        const bal = (k: string) => d.led.filter((l) => l.employee_id === e.id && l.leave_kind === k).reduce((s, l) => s + l.amount_centihours, 0);
        return (
          <div key={e.id} className={cn("rounded-xl border bg-card p-5 shadow-sm", !e.active && "opacity-60")}>
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-display text-xl text-foreground">{e.full_name}</h3>
              {(() => { const ct = d.ct.find((x) => x.employee_id === e.id); return ct && (
                <span className="text-sm text-muted-foreground">Inquadramento: <b className="text-foreground">{CONTRACT_KINDS.find((k) => k.value === ct.kind)?.label}</b>{ct.weekly_contract_minutes != null && <> · <b className="text-foreground">{fmtH(ct.weekly_contract_minutes * 100 / 60)} h</b> settimanali</>}</span>); })()}
              {(() => { const mine = d.er.filter((x) => x.employee_id === e.id); return mine.length > 0 && (
                <label className="flex items-center gap-2 text-sm text-muted-foreground">Mansione principale
                  <select aria-label={`Mansione principale ${e.full_name}`} className="h-8 rounded-md border bg-background px-2 text-sm text-foreground" value={mine.find((x) => x.is_primary)?.role_id ?? ""} onChange={(ev) => setPrimary(e, ev.target.value)}>
                    <option value="">—</option>
                    {mine.map((x) => { const r = d.roles.find((r) => r.id === x.role_id); return <option key={x.role_id} value={x.role_id}>{r?.departments?.name} · {r?.name}</option>; })}
                  </select>
                </label>); })()}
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
                              {r.departments?.name} · {r.name}{d.er.some((x) => x.employee_id === e.id && x.role_id === r.id && x.is_primary) && " ★"}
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

function pickProfile(cps: CP[], kind: string, weeklyMin: number | null): string {
  const exact = cps.find((c) => c.code === kind);
  if (exact) return exact.id;
  const fam = cps.filter((c) => c.code.startsWith(kind)).sort((a, b) => (a.max_weekly_minutes ?? 1e9) - (b.max_weekly_minutes ?? 1e9));
  const fit = fam.find((c) => weeklyMin == null || (c.max_weekly_minutes ?? 1e9) >= weeklyMin) ?? fam[fam.length - 1];
  return (fit ?? cps[0])?.id ?? "";
}

function NewPerson({ tenantId, year, cps, locs, roles, run }: { tenantId: string; year: number; cps: CP[]; locs: Loc[]; roles: Role[]; run: (f: () => Promise<unknown>) => Promise<void> }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ContractKind>("tempo_pieno");
  const [weekly, setWeekly] = useState("40");
  const [ferie, setFerie] = useState("");
  const [perm, setPerm] = useState("");
  const [loc, setLoc] = useState(locs[0]?.id ?? "");
  const [role, setRole] = useState("");
  const c = (v: string) => Math.round(Number(v.replace(",", ".") || 0) * 100);
  const locRoles = roles.filter((r) => r.location_id === loc);
  const field = "flex flex-col gap-1 text-xs font-medium text-muted-foreground";
  const sel = "h-9 rounded-md border bg-background px-2 text-sm text-foreground";
  return (
    <StepCard title="Nuova persona" hint="Inquadramento e ore sono visibili solo ai manager. Mansioni secondarie e ulteriori si aggiungono poi sulla scheda della persona.">
      <form className="grid gap-3 md:grid-cols-3" onSubmit={(ev) => { ev.preventDefault(); if (!name.trim()) return;
        run(async () => {
          const wm = weekly ? Math.round(Number(weekly.replace(",", ".")) * 60) : null;
          const e = await must(supabase.from("employees").insert({ tenant_id: tenantId, full_name: name.trim(), contract_profile_id: pickProfile(cps, kind, wm) }).select("id").single());
          const today = new Date().toISOString().slice(0, 10);
          await must(supabase.from("employment_contracts").insert({ tenant_id: tenantId, employee_id: e.id, kind, weekly_contract_minutes: wm, valid_period: `[${today},)` }));
          if (loc) await must(supabase.from("employee_locations").insert({ tenant_id: tenantId, employee_id: e.id, location_id: loc }));
          if (loc && role) await must(supabase.from("employee_roles").insert({ tenant_id: tenantId, employee_id: e.id, role_id: role, is_primary: true }));
          const led = [["ferie", c(ferie)], ["permesso", c(perm)]].filter(([, v]) => (v as number) > 0)
            .map(([k, v]) => ({ tenant_id: tenantId, employee_id: e.id, leave_kind: k as "ferie" | "permesso", vacation_year: year, kind: "carry_over" as const, amount_centihours: v as number, note: "Saldo iniziale" }));
          if (led.length) await must(supabase.from("leave_ledger").insert(led));
        }); setName(""); setFerie(""); setPerm(""); setRole(""); }}>
        <label className={field}>Nome e cognome<Input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className={field}>Inquadramento
          <select className={sel} value={kind} onChange={(e) => { const k = e.target.value as ContractKind; setKind(k); if (k === "tempo_pieno") setWeekly("40"); }}>
            {CONTRACT_KINDS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
          </select>
        </label>
        <label className={field}>Ore settimanali da contratto<Input inputMode="decimal" value={weekly} onChange={(e) => setWeekly(e.target.value)} /></label>
        <label className={field}>Locale principale
          <select className={sel} value={loc} onChange={(e) => { setLoc(e.target.value); setRole(""); }}>
            {locs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
        <label className={field}>Mansione principale
          <select className={sel} value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">— scegli —</option>
            {locRoles.map((r) => <option key={r.id} value={r.id}>{r.departments?.name} · {r.name}</option>)}
          </select>
        </label>
        <div className="flex gap-2">
          <label className={field}>Ferie residue (ore)<Input inputMode="decimal" value={ferie} onChange={(e) => setFerie(e.target.value)} /></label>
          <label className={field}>Permessi residui (ore)<Input inputMode="decimal" value={perm} onChange={(e) => setPerm(e.target.value)} /></label>
        </div>
        <Button type="submit" className="md:col-span-3 md:justify-self-start"><Plus className="mr-1 h-4 w-4" />Aggiungi persona</Button>
      </form>
    </StepCard>
  );
}
