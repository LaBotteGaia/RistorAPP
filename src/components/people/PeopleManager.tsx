import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { WEEKDAYS } from "@/lib/presets";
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
type Contract = { id: string; employee_id: string; kind: string; weekly_contract_minutes: number | null };
type Link = { employee_id: string; location_id?: string; role_id?: string; is_primary?: boolean };
type Ledger = { employee_id: string; leave_kind: string; amount_centihours: number };
type Pref = { employee_id: string; weekday: number; window_code: string; pref: string };
type ContractKind = (typeof CONTRACT_KINDS)[number]["value"];

const fmtH = (c: number) => (c / 100).toLocaleString("it-IT", { maximumFractionDigits: 2 });

export function PeopleManager({ tenantId, vacationStartMonth }: { tenantId: string; vacationStartMonth: number }) {
  const qc = useQueryClient();
  const key = ["people", tenantId];
  const year = vacationYear(vacationStartMonth);
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [emps, locs, roles, cps, el, er, led, ct, prefs, wins] = await Promise.all([
        must(supabase.from("employees").select("id,full_name,active,contract_profile_id").eq("tenant_id", tenantId).order("full_name")),
        must(supabase.from("locations").select("id,name").eq("tenant_id", tenantId).order("created_at")),
        must(supabase.from("roles").select("id,name,location_id,departments(name)").eq("tenant_id", tenantId).order("name")),
        must(supabase.from("contract_profiles").select("id,name,code,max_weekly_minutes").eq("tenant_id", tenantId).order("name")),
        must(supabase.from("employee_locations").select("employee_id,location_id").eq("tenant_id", tenantId)),
        must(supabase.from("employee_roles").select("employee_id,role_id,is_primary").eq("tenant_id", tenantId)),
        must(supabase.from("leave_ledger").select("employee_id,leave_kind,amount_centihours").eq("tenant_id", tenantId).eq("vacation_year", year)),
        must(supabase.from("employment_contracts").select("id,employee_id,kind,weekly_contract_minutes").eq("tenant_id", tenantId)),
        must(supabase.from("employee_service_prefs").select("employee_id,weekday,window_code,pref").eq("tenant_id", tenantId)),
        must(supabase.from("service_windows").select("code,label,sort_order").eq("tenant_id", tenantId).order("sort_order")),
      ]);
      return { emps: emps as Emp[], locs: locs as Loc[], roles: roles as unknown as Role[], cps: cps as CP[], el: el as Link[], er: er as Link[], led: led as Ledger[], ct: ct as Contract[], prefs: prefs as Pref[], wins: [...new Map((wins as { code: string; label: string }[]).map((w) => [w.code, w.label])).entries()] };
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
              <NameEdit e={e} onSave={(v) => run(() => must(supabase.from("employees").update({ full_name: v }).eq("id", e.id)))} />
              {(() => { const ct = d.ct.find((x) => x.employee_id === e.id); return ct && (
                <ContractEdit ct={ct} onSave={(kind, wm) => run(async () => {
                  await must(supabase.from("employment_contracts").update({ kind: kind as ContractKind, weekly_contract_minutes: wm }).eq("id", ct.id));
                  await must(supabase.from("employees").update({ contract_profile_id: pickProfile(d.cps, kind, wm) }).eq("id", e.id));
                })} />); })()}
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
            <Prefs prefs={d.prefs.filter((p) => p.employee_id === e.id)} wins={d.wins}
              onAdd={(weekday, window_code, pref) => run(() => must(supabase.from("employee_service_prefs").upsert({ tenant_id: tenantId, employee_id: e.id, weekday, window_code, pref })))}
              onDel={(p) => run(() => must(supabase.from("employee_service_prefs").delete().eq("employee_id", e.id).eq("weekday", p.weekday).eq("window_code", p.window_code)))} />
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

function NameEdit({ e, onSave }: { e: Emp; onSave: (v: string) => void }) {
  const [v, setV] = useState(e.full_name);
  return <Input aria-label="Nome e cognome" className="h-9 w-56 font-display text-lg" value={v} onChange={(x) => setV(x.target.value)} onBlur={() => v.trim() && v !== e.full_name && onSave(v.trim())} />;
}

function ContractEdit({ ct, onSave }: { ct: Contract; onSave: (kind: string, wm: number | null) => void }) {
  const [h, setH] = useState(ct.weekly_contract_minutes == null ? "" : String(ct.weekly_contract_minutes / 60).replace(".", ","));
  const wm = (v: string) => (v.trim() ? Math.round(Number(v.replace(",", ".")) * 60) : null);
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <span>Inquadramento</span>
      <select aria-label="Inquadramento" className="h-8 rounded-md border bg-background px-2 text-sm text-foreground" value={ct.kind} onChange={(x) => onSave(x.target.value, wm(h))}>
        {CONTRACT_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
      </select>
      <Input aria-label="Ore settimanali da contratto" inputMode="decimal" className="h-8 w-16" value={h} onChange={(x) => setH(x.target.value)} onBlur={() => wm(h) !== ct.weekly_contract_minutes && onSave(ct.kind, wm(h))} />
      <span>h/settimana</span>
    </div>
  );
}

function Prefs({ prefs, wins, onAdd, onDel }: { prefs: Pref[]; wins: [string, string][]; onAdd: (d: number, w: string, p: string) => void; onDel: (p: Pref) => void }) {
  const [day, setDay] = useState(0);
  const [win, setWin] = useState("*");
  const [pref, setPref] = useState("never");
  const label = (w: string) => (w === "*" ? "tutto il giorno" : (wins.find(([c]) => c === w)?.[1] ?? w).toLowerCase());
  const sel = "h-8 rounded-md border bg-background px-2 text-sm text-foreground";
  return (
    <div className="mt-4 rounded-lg bg-muted/40 p-3">
      <p className="text-sm font-semibold text-foreground">Preferenze di servizio</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {prefs.length === 0 && <span className="text-xs text-muted-foreground">Nessuna preferenza.</span>}
        {[...prefs].sort((a, b) => a.weekday - b.weekday).map((p) => (
          <span key={p.weekday + p.window_code} className={cn("flex items-center gap-1 rounded-full border px-3 py-1 text-xs", p.pref === "never" ? "border-destructive/50 text-destructive" : "border-primary/50 text-primary")}>
            {p.pref === "never" ? "Mai" : "Sempre"} {WEEKDAYS[p.weekday]?.toLowerCase()} {label(p.window_code)}
            <button aria-label="Togli preferenza" onClick={() => onDel(p)}><X className="h-3 w-3" /></button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select aria-label="Tipo preferenza" className={sel} value={pref} onChange={(e) => setPref(e.target.value)}><option value="never">Mai</option><option value="always">Sempre presente</option></select>
        <select aria-label="Giorno" className={sel} value={day} onChange={(e) => setDay(Number(e.target.value))}>{WEEKDAYS.map((w, i) => <option key={w} value={i}>{w}</option>)}</select>
        <select aria-label="Fascia" className={sel} value={win} onChange={(e) => setWin(e.target.value)}>
          <option value="*">Tutto il giorno</option>{wins.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
        </select>
        <Button size="sm" variant="secondary" onClick={() => onAdd(day, win, pref)}><Plus className="mr-1 h-3.5 w-3.5" />Aggiungi</Button>
        <Button size="sm" variant="ghost" onClick={() => { onAdd(5, "*", "always"); onAdd(6, "*", "always"); }}>Sempre nel fine settimana</Button>
      </div>
    </div>
  );
}
