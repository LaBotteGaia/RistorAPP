import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { CONTRACT_KINDS, WEEKDAYS, vacationYear } from "@/lib/presets";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StepCard } from "@/components/wizard/StepCard";
import { AccessBlock } from "@/components/people/AccessBlock";
import { cn } from "@/lib/utils";

type Emp = { id: string; full_name: string; email: string | null; exempt_from_clock: boolean; pin_hash: string | null; user_id: string | null; active: boolean; contract_profile_id: string | null; min_shifts_week: number | null; max_shifts_week: number | null; max_shifts_by_window: Record<string, number>; split_pref: string; split_days_target: number | null; hour_margin_min: number | null };
type Loc = { id: string; name: string };
type Role = { id: string; name: string; location_id: string; departments: { name: string } | null };
type CP = { id: string; name: string; code: string; max_weekly_minutes: number | null };
type Contract = { id: string; employee_id: string; kind: string; weekly_contract_minutes: number | null; job_title: string | null; ccnl_level: string | null; hired_on: string | null };
type Link = { employee_id: string; location_id?: string; role_id?: string; is_primary?: boolean; level?: number };
type Ledger = { employee_id: string; leave_kind: string; amount_centihours: number };
type Pref = { employee_id: string; weekday: number; window_code: string; pref: string };
type ContractKind = (typeof CONTRACT_KINDS)[number]["value"];

const fmtH = (c: number) => (c / 100).toLocaleString("it-IT", { maximumFractionDigits: 2 });

export function PeopleManager({ tenantId, vacationStartMonth }: { tenantId: string; vacationStartMonth: number }) {
  const qc = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const key = ["people", tenantId];
  const year = vacationYear(vacationStartMonth);
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [emps, locs, roles, cps, el, er, led, ct, prefs, wins] = await Promise.all([
        must(supabase.from("employees").select("id,full_name,email,exempt_from_clock,pin_hash,user_id,active,contract_profile_id,min_shifts_week,max_shifts_week,max_shifts_by_window,split_pref,split_days_target,hour_margin_min").eq("tenant_id", tenantId).order("full_name")),
        must(supabase.from("locations").select("id,name").eq("tenant_id", tenantId).order("created_at")),
        must(supabase.from("roles").select("id,name,location_id,departments(name)").eq("tenant_id", tenantId).is("archived_at", null).order("sort_order").order("name")),
        must(supabase.from("contract_profiles").select("id,name,code,max_weekly_minutes").eq("tenant_id", tenantId).order("name")),
        must(supabase.from("employee_locations").select("employee_id,location_id").eq("tenant_id", tenantId)),
        must(supabase.from("employee_roles").select("employee_id,role_id,is_primary,level").eq("tenant_id", tenantId)),
        must(supabase.from("leave_ledger").select("employee_id,leave_kind,amount_centihours").eq("tenant_id", tenantId).eq("vacation_year", year)),
        must(supabase.from("employment_contracts").select("id,employee_id,kind,weekly_contract_minutes,job_title,ccnl_level,hired_on").eq("tenant_id", tenantId)),
        must(supabase.from("employee_service_prefs").select("employee_id,weekday,window_code,pref").eq("tenant_id", tenantId)),
        must(supabase.from("service_windows").select("code,label,sort_order").eq("tenant_id", tenantId).order("sort_order")),
      ]);
      return { emps: emps as unknown as Emp[], locs: locs as Loc[], roles: roles as unknown as Role[], cps: cps as CP[], el: el as Link[], er: er as Link[], led: led as Ledger[], ct: ct as Contract[], prefs: prefs as Pref[], wins: [...new Map((wins as { code: string; label: string }[]).map((w) => [w.code, w.label])).entries()] };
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
      await must(supabase.from("employee_roles").insert({ tenant_id: tenantId, employee_id: e.id, role_id: r.id, is_primary: !d.er.some((x) => x.employee_id === e.id), level: d.er.some((x) => x.employee_id === e.id) ? 2 : 1 }));
    } else await must(supabase.from("employee_roles").delete().eq("employee_id", e.id).eq("role_id", r.id));
  });

  const setPrimary = (e: Emp, roleId: string) => run(async () => {
    await must(supabase.from("employee_roles").update({ is_primary: false, level: 2 }).eq("employee_id", e.id).eq("is_primary", true));
    if (roleId) await must(supabase.from("employee_roles").update({ is_primary: true, level: 1 }).eq("employee_id", e.id).eq("role_id", roleId));
  });
  const setLevel = (e: Emp, roleId: string, level: number) => run(async () => {
    if (level === 1) {
      await must(supabase.from("employee_roles").update({ is_primary: false, level: 2 }).eq("employee_id", e.id).eq("is_primary", true));
      await must(supabase.from("employee_roles").update({ is_primary: true, level: 1 }).eq("employee_id", e.id).eq("role_id", roleId));
    } else await must(supabase.from("employee_roles").update({ is_primary: false, level }).eq("employee_id", e.id).eq("role_id", roleId));
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-end"><Button onClick={() => setNewOpen(true)}><Plus className="mr-1 h-4 w-4" />Nuova persona</Button></div>
      <Dialog open={newOpen} onOpenChange={setNewOpen}><DialogContent className="max-w-3xl"><DialogHeader><DialogTitle className="font-display text-2xl">Nuova persona</DialogTitle></DialogHeader>
      <NewPerson onDone={() => setNewOpen(false)} tenantId={tenantId} year={year} cps={d.cps} locs={d.locs} roles={d.roles} run={run} /></DialogContent></Dialog>
      {d.emps.length === 0 && <p className="text-muted-foreground">Nessuna persona ancora.</p>}
      <ul className="divide-y rounded-xl border bg-card shadow-sm">
        {d.emps.map((x) => {
          const ct = d.ct.find((c) => c.employee_id === x.id);
          const pr = d.er.find((r) => r.employee_id === x.id && r.is_primary);
          const role = d.roles.find((r) => r.id === pr?.role_id);
          return (
            <li key={x.id}>
              <button onClick={() => setOpenId(x.id)} className={cn("flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-left hover:bg-muted/50", !x.active && "opacity-60")}>
                <span className="font-display text-lg text-foreground">{x.full_name}</span>
                <span className="text-sm text-muted-foreground">{role ? role.name : "Nessuna mansione"}</span>
                {x.user_id ? <span className="rounded-full bg-primary/10 px-2 text-xs leading-5 text-primary">App attiva</span> : null}
                {x.exempt_from_clock ? <span className="rounded-full bg-muted px-2 text-xs leading-5">Forfait</span> : null}
                <span className="ml-auto text-sm text-muted-foreground">{CONTRACT_KINDS.find((k) => k.value === ct?.kind)?.label}{ct?.weekly_contract_minutes != null && ` · ${fmtH(ct.weekly_contract_minutes * 100 / 60)} h`}{!x.active && " · non attivo"}{ct?.job_title && <span className="block text-xs">{ct.job_title}{ct.ccnl_level && ` · liv. ${ct.ccnl_level}`}{ct.hired_on && ` · dal ${ct.hired_on.split("-").reverse().join("/")}`}</span>}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <Dialog open={!!openId} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle className="font-display text-2xl">Scheda persona</DialogTitle></DialogHeader>
          {(() => { const e = d.emps.find((x) => x.id === openId); if (!e) return null;
        const bal = (k: string) => d.led.filter((l) => l.employee_id === e.id && l.leave_kind === k).reduce((s, l) => s + l.amount_centihours, 0);
        return (
          <div>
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
            <AccessBlock key={e.id} tenantId={tenantId} e={e} onChanged={() => qc.invalidateQueries({ queryKey: key })} />
            <ShiftLimits e={e} wins={d.wins} onSave={(week, byWin) => run(() => must(supabase.from("employees").update({ max_shifts_week: week, max_shifts_by_window: byWin }).eq("id", e.id)))}
              onMin={(n) => run(() => must(supabase.from("employees").update({ min_shifts_week: n }).eq("id", e.id)))}
              onMargin={(m) => run(() => must(supabase.from("employees").update({ hour_margin_min: m }).eq("id", e.id)))} />
            <div className="mt-4 rounded-lg bg-muted/40 p-3">
              <p className="text-sm font-semibold text-foreground">Turni singoli o spezzati</p>
              <p className="text-xs text-muted-foreground">Spezzato = pranzo e cena nello stesso giorno. La preferenza viene favorita nell'assegnazione automatica, senza bloccare.</p>
              <div className="mt-2 grid grid-cols-3 gap-1">
                {([["neutral", "Indifferente"], ["single", "Preferisce singoli"], ["split", "Preferisce spezzati"]] as const).map(([v, l]) => (
                  <button key={v} onClick={() => run(() => must(supabase.from("employees").update({ split_pref: v }).eq("id", e.id)))}
                    className={cn("min-h-10 rounded-md border px-2 text-xs", (e.split_pref ?? "neutral") === v ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted")}>{l}</button>
                ))}
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm">Giorni di spezzato desiderati a settimana
                <select aria-label="Giorni di spezzato" className="h-8 rounded-md border bg-background px-2 text-sm" value={e.split_days_target ?? ""}
                  onChange={(ev) => { const v = ev.target.value === "" ? null : Number(ev.target.value); run(() => must(supabase.from("employees").update({ split_days_target: v }).eq("id", e.id))); }}>
                  <option value="">Automatico</option>
                  {[0, 1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                </select></label>
              <p className="mt-1 text-xs text-muted-foreground">Es. 0 = solo turni singoli su più giorni; 3 = giornate piene e più giorni liberi. Per scegliere mattine e sere usa i turni massimi per fascia qui sopra. Se impostato, prevale sulla preferenza qui sopra.</p>
            </div>
            <PrefGrid prefs={d.prefs.filter((p) => p.employee_id === e.id)} wins={d.wins}
              onSet={(weekday, window_code, pref) => run(() => pref
                ? must(supabase.from("employee_service_prefs").upsert({ tenant_id: tenantId, employee_id: e.id, weekday, window_code, pref }))
                : must(supabase.from("employee_service_prefs").delete().eq("employee_id", e.id).eq("weekday", weekday).eq("window_code", window_code)))} />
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
                          const link = d.er.find((x) => x.employee_id === e.id && x.role_id === r.id);
                          const lv = link ? (link.is_primary ? 1 : link.level ?? 2) : 0;
                          return (
                            <span key={r.id} className="inline-flex items-center gap-1">
                              <button aria-pressed={on} onClick={() => toggleRole(e, r, !on)}
                                className={cn("rounded-full border px-3 py-1 text-sm", on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}>
                                {r.departments?.name} · {r.name}{lv === 1 && " ★"}
                              </button>
                              {on && (
                                <select aria-label={`Livello ${r.name}`} value={lv} onChange={(ev) => setLevel(e, r.id, Number(ev.target.value))}
                                  className="h-8 rounded-md border bg-background px-1 text-xs text-foreground">
                                  <option value={1}>Principale</option>
                                  <option value={2}>Supporto</option>
                                  <option value={3}>Estrema necessità</option>
                                </select>
                              )}
                            </span>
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
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Inquadramenti senza regole orarie standard: nessun profilo viene assegnato. */
function pickProfile(cps: CP[], kind: string, weeklyMin: number | null): string | null {
  const exact = cps.find((c) => c.code === kind);
  if (exact) return exact.id;
  const fam = cps.filter((c) => c.code.startsWith(kind)).sort((a, b) => (a.max_weekly_minutes ?? 1e9) - (b.max_weekly_minutes ?? 1e9));
  if (fam.length === 0) return null;
  const fit = fam.find((c) => weeklyMin == null || (c.max_weekly_minutes ?? 1e9) >= weeklyMin) ?? fam[fam.length - 1];
  return fit?.id ?? null;
}

function NewPerson({ onDone, tenantId, year, cps, locs, roles, run }: { onDone: () => void; tenantId: string; year: number; cps: CP[]; locs: Loc[]; roles: Role[]; run: (f: () => Promise<unknown>) => Promise<void> }) {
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
    <StepCard title="" hint="Inquadramento e ore sono visibili solo ai manager. Mansioni secondarie e ulteriori si aggiungono poi sulla scheda della persona.">
      <form className="grid gap-3 md:grid-cols-3" onSubmit={(ev) => { ev.preventDefault(); if (!name.trim()) return;
        run(async () => {
          const wm = weekly ? Math.round(Number(weekly.replace(",", ".")) * 60) : null;
          const e = await must(supabase.from("employees").insert({ tenant_id: tenantId, full_name: name.trim(), contract_profile_id: pickProfile(cps, kind, wm) }).select("id").single());
          const today = new Date().toISOString().slice(0, 10);
          await must(supabase.from("employment_contracts").insert({ tenant_id: tenantId, employee_id: e.id, kind, weekly_contract_minutes: wm, valid_period: `[${today},)` }));
          if (loc) await must(supabase.from("employee_locations").insert({ tenant_id: tenantId, employee_id: e.id, location_id: loc }));
          if (loc && role) await must(supabase.from("employee_roles").insert({ tenant_id: tenantId, employee_id: e.id, role_id: role, is_primary: true, level: 1 }));
          const led = [["ferie", c(ferie)], ["permesso", c(perm)]].filter(([, v]) => (v as number) > 0)
            .map(([k, v]) => ({ tenant_id: tenantId, employee_id: e.id, leave_kind: k as "ferie" | "permesso", vacation_year: year, kind: "carry_over" as const, amount_centihours: v as number, note: "Saldo iniziale" }));
          if (led.length) await must(supabase.from("leave_ledger").insert(led));
        }); setName(""); setFerie(""); setPerm(""); setRole(""); onDone(); }}>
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

const CYCLE: (string | null)[] = [null, "always", "avoid", "never"];
function PrefGrid({ prefs, wins, onSet }: { prefs: Pref[]; wins: [string, string][]; onSet: (d: number, w: string, p: string | null) => void }) {
  const rows: [string, string][] = [["*", "Tutto il giorno"], ...wins];
  return (
    <div className="mt-4 rounded-lg bg-muted/40 p-3">
      <p className="text-sm font-semibold text-foreground">Preferenze di servizio</p>
      <p className="text-xs text-muted-foreground">Tocca una casella: neutro → preferito → sfavorito → indisponibile. Gli indisponibili non vengono mai assegnati in automatico; gli sfavoriti solo se serve, distribuendoli tra tutti.</p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-xs">
          <thead><tr><th />{WEEKDAYS.map((w) => <th key={w} className="font-semibold text-muted-foreground">{w.slice(0, 3)}</th>)}</tr></thead>
          <tbody>
            {rows.map(([code, label]) => (
              <tr key={code}>
                <th className="whitespace-nowrap pr-2 text-left font-medium text-foreground">{label}</th>
                {WEEKDAYS.map((w, i) => {
                  const cur = prefs.find((p) => p.weekday === i && p.window_code === code)?.pref ?? null;
                  const next = CYCLE[(CYCLE.indexOf(cur) + 1) % CYCLE.length] ?? null;
                  return (
                    <td key={w}>
                      <button aria-label={`${label} ${w}`} onClick={() => onSet(i, code, next)}
                        className={cn("h-8 w-full min-w-12 rounded-md border text-[11px]", cur === "always" ? "border-primary bg-primary text-primary-foreground" : cur === "never" ? "border-destructive bg-destructive text-destructive-foreground" : cur === "avoid" ? "border-accent bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-muted")}>
                        {cur === "always" ? "Preferito" : cur === "never" ? "Indisponibile" : cur === "avoid" ? "Sfavorito" : "—"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ShiftLimits({ e, wins, onSave, onMin, onMargin }: { e: Emp; wins: [string, string][]; onSave: (week: number | null, byWin: Record<string, number>) => void; onMin: (n: number | null) => void; onMargin: (m: number | null) => void }) {
  const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.round(Number(v))));
  const byWin = e.max_shifts_by_window ?? {};
  const setWin = (code: string, v: string) => {
    const n = num(v); const next = { ...byWin };
    if (n == null || Number.isNaN(n)) delete next[code]; else next[code] = n;
    onSave(e.max_shifts_week, next);
  };
  return (
    <div className="mt-4 rounded-lg border p-3">
      <p className="text-sm font-semibold">Turni massimi a settimana <span className="font-normal text-muted-foreground">(vuoto = nessun limite)</span></p>
      <div className="mt-2 flex flex-wrap gap-3">
        <label className="flex items-center gap-2 text-sm">Totale
          <Input key={`t${e.max_shifts_week}`} type="number" min={0} className="h-8 w-16" defaultValue={e.max_shifts_week ?? ""}
            onBlur={(x) => { const n = num(x.target.value); if (n !== e.max_shifts_week) onSave(n, byWin); }} /></label>
        {wins.map(([code, label]) => (
          <label key={code} className="flex items-center gap-2 text-sm">{label}
            <Input key={`${code}${byWin[code]}`} type="number" min={0} className="h-8 w-16" defaultValue={byWin[code] ?? ""}
              onBlur={(x) => { if (num(x.target.value) !== (byWin[code] ?? null)) setWin(code, x.target.value); }} /></label>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm">Turni minimi a settimana
        <Input key={`m${e.min_shifts_week}`} type="number" min={0} className="h-8 w-16" defaultValue={e.min_shifts_week ?? ""}
          onBlur={(x) => { const n = num(x.target.value); if (n !== e.min_shifts_week) onMin(n); }} /></label>
      <label className="mt-3 flex items-center gap-2 text-sm">Margine ore libere (personale)
        <Input key={`g${e.hour_margin_min}`} inputMode="decimal" className="h-8 w-16" placeholder="locale" defaultValue={e.hour_margin_min == null ? "" : String(e.hour_margin_min / 60).replace(".", ",")}
          onBlur={(x) => { const v = x.target.value.trim().replace(",", "."); const m = v === "" || isNaN(Number(v)) ? null : Math.max(0, Math.round(Number(v) * 60)); if (m !== e.hour_margin_min) onMargin(m); }} /></label>
      <p className="mt-1 text-xs text-muted-foreground">Ore del contratto lasciate libere per le uscite variabili. Vuoto = margine del locale. Non vale per chiamata e collaboratori.</p>
      <p className="mt-2 text-xs text-muted-foreground">Chi è sotto il minimo ha la precedenza. I massimi si superano solo se nessun altro può coprire il turno.</p>
    </div>
  );
}
