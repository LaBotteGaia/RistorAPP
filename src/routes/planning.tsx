import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ShareBar } from "@/components/report/ShareBar";
import { toast } from "sonner";
import { CalendarRange, ChevronLeft, ChevronRight, Lock, Pencil, Plus, RefreshCw, Sparkles, Trash2, Wand2, FileText, Unlock, UserMinus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { WEEKDAYS, vacationYear } from "@/lib/presets";
import { addDays, daysBetween, mondayOf } from "@/lib/week";
import { autoAssign, FLEXIBLE_KINDS, eveningOverLimit, withDefaults, plannableMinutes, type ACand, type AShift } from "@/lib/autoassign";
import { AppShell } from "@/components/app/AppShell";
import { LocationTabs, useLocations } from "@/components/wizard/LocationTabs";
import { Button } from "@/components/ui/button";
import type { Tenant } from "@/routes/wizard";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/planning")({
  head: () => ({
    meta: [
      { title: "Planning turni settimanale — Turni & Ferie" },
      { name: "description", content: "Genera la settimana dalla settimana tipo, assegna le persone e conferma i turni per gruppo di lavoro." },
      { property: "og:title", content: "Planning turni settimanale — Turni & Ferie" },
      { property: "og:description", content: "Genera la settimana dalla settimana tipo, assegna le persone e conferma i turni per gruppo di lavoro." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell title="Planning turni" wide>{(t) => <Planning tenant={t} />}</AppShell>,
});

type Shift = { id: string; role_id: string; employee_id: string | null; service_date: string; starts_at: string; ends_at: string; status: string;
  roles: { name: string; department_id: string; sort_order: number; departments: { name: string; work_group_id: string } | null } | null; service_windows: { label: string; code: string } | null; service_window_id?: string | null };
type Reason = "ferie" | "permesso" | "malattia" | "altro";
const REASONS: { v: Reason; l: string }[] = [{ v: "ferie", l: "Ferie" }, { v: "permesso", l: "Permesso" }, { v: "malattia", l: "Malattia" }, { v: "altro", l: "Altro" }];
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });

function Planning({ tenant }: { tenant: Tenant }) {
  const qc = useQueryClient();
  const locs = useLocations(tenant.id).data ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const loc = locs.find((l) => l.id === sel) ?? locs[0];
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  const [reason, setReason] = useState<Reason>("altro");
  const [note, setNote] = useState("");
  const [report, setReport] = useState<string | null>(null);
  const key = ["planning", loc?.id, week];
  const q = useQuery({
    queryKey: key, enabled: !!loc,
    queryFn: async () => {
      const [shifts, emps, er, el, weeks, wgs, roles, wins, areas, locRow] = await Promise.all([
        must(supabase.from("shifts").select("id,service_window_id,role_id,employee_id,service_date,starts_at,ends_at,status,roles(name,department_id,sort_order,departments(name,work_group_id)),service_windows(label,code)")
          .eq("location_id", loc!.id).gte("service_date", week).lte("service_date", addDays(week, 6)).neq("status", "cancelled").order("starts_at")),
        must(supabase.from("employees").select("id,full_name").eq("tenant_id", tenant.id).eq("active", true).order("full_name")),
        must(supabase.from("employee_roles").select("employee_id,role_id,is_primary,level").eq("tenant_id", tenant.id)),
        must(supabase.from("employee_locations").select("employee_id,location_id").eq("location_id", loc!.id)),
        must(supabase.from("schedule_weeks").select("work_group_id,status").eq("tenant_id", tenant.id).eq("week_start", week)),
        must(supabase.from("work_groups").select("id,name").eq("tenant_id", tenant.id).order("sort_order")),
        must(supabase.from("roles").select("id,name,department_id,departments(work_group_id)").eq("location_id", loc!.id).is("archived_at", null).order("sort_order").order("name")),
        must(supabase.from("service_windows").select("id,label").eq("location_id", loc!.id).order("sort_order")),
        must(supabase.from("operational_areas").select("id,department_id").eq("location_id", loc!.id)),
        must(supabase.from("locations").select("schedule_rules").eq("id", loc!.id).single()),
      ]);
      return { shifts: shifts as unknown as Shift[], emps: emps as { id: string; full_name: string }[], er: er as { employee_id: string; role_id: string; is_primary: boolean }[], rules: withDefaults((locRow as { schedule_rules: unknown }).schedule_rules),
        el: el as { employee_id: string }[], weeks: weeks as { work_group_id: string; status: string }[], wgs: wgs as { id: string; name: string }[],
        roles: roles as unknown as { id: string; name: string; department_id: string; departments: { work_group_id: string } | null }[],
        wins: wins as { id: string; label: string }[], areas: areas as { id: string; department_id: string }[] };
    },
  });
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) toast.success(ok); await qc.invalidateQueries({ queryKey: ["planning"] }); } catch (e) { toast.error((e as Error).message); } };

  const d = q.data;
  const confirmed = (wg?: string) => !!d?.weeks.some((w) => w.work_group_id === wg && w.status === "confirmed");
  const groups = d ? d.wgs.filter((g) => d.roles.some((r) => r.departments?.work_group_id === g.id) || d.shifts.some((s) => s.roles?.departments?.work_group_id === g.id)) : [];
  const hasShifts = !!d?.shifts.length;
  // Turni serali oltre il tetto della persona: evidenziati in tabella e report (non in stampa).
  const over = d ? eveningOverLimit(d.shifts.map((s) => ({ id: s.id, employee_id: s.employee_id, role_id: s.role_id, window_code: s.service_windows?.code ?? null, start: Date.parse(s.starts_at) })),
    d.rules ?? withDefaults(null), (e) => d.er.filter((x) => x.employee_id === e).map((x) => ({ role_id: x.role_id, primary: x.is_primary }))) : new Set<string>();
  const anyConfirmed = groups.some((g) => confirmed(g.id));

  const SHIFT_COLS = "id,service_window_id,role_id,employee_id,service_date,starts_at,ends_at,status,roles(name,department_id,sort_order,departments(name,work_group_id)),service_windows(label,code)";
  const loadShifts = async (from: string) => must(supabase.from("shifts").select(SHIFT_COLS)
    .eq("location_id", loc!.id).gte("service_date", from).lte("service_date", addDays(from, 6)).neq("status", "cancelled").order("starts_at")) as unknown as Promise<Shift[]>;

  /** Rigenera una settimana dalla settimana tipo: sostituisce le bozze dei gruppi non confermati e riassegna le persone. */
  const genWeek = async (wk: string, wg?: string) => {
    const { data, error } = await supabase.rpc("generate_week", { p_location: loc!.id, p_week_start: wk, ...(wg ? { p_work_group: wg } : {}) });
    if (error) throw new Error(error.message);
    const n = await assign(wk, wg);
    return { created: (data as number) ?? 0, assigned: n };
  };
  const generate = () => {
    if (d && d.shifts.some((s) => !confirmed(s.roles?.departments?.work_group_id)) &&
      !window.confirm("I turni in bozza di questa settimana verranno ricreati dalla settimana tipo. Le settimane confermate non cambiano. Continuare?")) return;
    run(async () => {
      const r = await genWeek(week);
      toast.success(`Settimana dal ${fmtDay(week)}: ${r.created} turni creati, ${r.assigned} assegnati`);
    });
  };
  const generateGroup = (wg: string, name: string) => {
    if (d && d.shifts.some((s) => s.roles?.departments?.work_group_id === wg) &&
      !window.confirm(`I turni in bozza di ${name} di questa settimana verranno ricreati dalla settimana tipo. Gli altri reparti non cambiano. Continuare?`)) return;
    run(async () => { const r = await genWeek(week, wg); toast.success(`${name}: ${r.created} turni creati, ${r.assigned} assegnati`); });
  };
  const [rangeFrom, setRangeFrom] = useState(() => addDays(mondayOf(new Date()), 7));
  const [rangeTo, setRangeTo] = useState(() => addDays(mondayOf(new Date()), 28));
  const [busy, setBusy] = useState("");
  const generateRange = () => {
    const from = mondayOf(new Date(rangeFrom + "T12:00:00")), to = mondayOf(new Date(rangeTo + "T12:00:00"));
    if (to < from) { toast.error("La data finale viene prima di quella iniziale"); return; }
    const weeks: string[] = []; for (let w = from; w <= to; w = addDays(w, 7)) weeks.push(w);
    if (weeks.length > 26) { toast.error("Massimo 26 settimane alla volta"); return; }
    if (!window.confirm(`Genero ${weeks.length} settimane (${fmtDay(from)} – ${fmtDay(addDays(to, 6))}). Le bozze esistenti verranno ricreate, le settimane confermate restano invariate. Continuare?`)) return;
    run(async () => {
      let c = 0, a = 0;
      try {
        // in ordine: ogni settimana usa la precedente come storia per la rotazione
        for (const [i, w] of weeks.entries()) { setBusy(`Settimana ${i + 1} di ${weeks.length}…`); const r = await genWeek(w); c += r.created; a += r.assigned; }
      } finally { setBusy(""); }
      setWeek(from);
      toast.success(`${weeks.length} settimane generate: ${c} turni, ${a} assegnati`);
    });
  };

  /** Assegna i turni liberi della settimana wk applicando le regole del locale. Restituisce quanti ne ha assegnati. */
  const assign = async (wk: string, onlyWg?: string): Promise<number> => {
    const from = new Date(addDays(wk, -7) + "T00:00:00Z").toISOString(), to = new Date(addDays(wk, 8) + "T00:00:00Z").toISOString();
    const [cur, prev, other, weeks, locRow, er, prefs, cts, emps, cps, leaves, el] = await Promise.all([
      loadShifts(wk), loadShifts(addDays(wk, -7)),
      must(supabase.from("shifts").select("employee_id,starts_at,ends_at").eq("tenant_id", tenant.id).neq("location_id", loc!.id).not("employee_id", "is", null).lt("starts_at", to).gt("ends_at", from)),
      must(supabase.from("schedule_weeks").select("work_group_id,status").eq("tenant_id", tenant.id).eq("week_start", wk)),
      must(supabase.from("locations").select("schedule_rules").eq("id", loc!.id).single()),
      must(supabase.from("employee_roles").select("employee_id,role_id,is_primary,level").eq("tenant_id", tenant.id)),
      must(supabase.from("employee_service_prefs").select("employee_id,weekday,window_code,pref").eq("tenant_id", tenant.id)),
      must(supabase.from("employment_contracts").select("employee_id,kind,weekly_contract_minutes,bypass_hour_limits").eq("tenant_id", tenant.id)),
      must(supabase.from("employees").select("id,contract_profile_id,min_shifts_week,max_shifts_week,max_shifts_by_window,split_pref,split_days_target,hour_margin_min").eq("tenant_id", tenant.id).eq("active", true)),
      must(supabase.from("contract_profiles").select("id,max_weekly_minutes").eq("tenant_id", tenant.id)),
      must(supabase.from("leave_requests").select("employee_id,starts_at,ends_at").eq("tenant_id", tenant.id).eq("status", "agreed").lt("starts_at", to).gt("ends_at", from)),
      must(supabase.from("employee_locations").select("employee_id").eq("location_id", loc!.id)),
    ]);
    const locked = (wg?: string) => (!!onlyWg && wg !== onlyWg) || weeks.some((w) => w.work_group_id === wg && w.status === "confirmed");
    if (!cur.some((s) => !s.employee_id && !locked(s.roles?.departments?.work_group_id))) return 0;
    const inLoc = new Set(el.map((x) => x.employee_id));
    const cands: ACand[] = emps.filter((e) => inLoc.has(e.id)).map((e) => {
      const ct = cts.find((c) => c.employee_id === e.id);
      const lim = ct?.bypass_hour_limits ? null : ct?.weekly_contract_minutes ?? cps.find((c) => c.id === e.contract_profile_id)?.max_weekly_minutes ?? null;
      const flex = !!ct && FLEXIBLE_KINDS.has(ct.kind);
      return { id: e.id, weeklyLimitMin: plannableMinutes(lim, flex, e.hour_margin_min, withDefaults(locRow.schedule_rules)), flexible: flex, maxShifts: e.max_shifts_week, minShifts: e.min_shifts_week, splitDaysTarget: (e as { split_days_target?: number | null }).split_days_target ?? null, splitPref: (e.split_pref ?? "neutral") as "neutral" | "single" | "split", maxShiftsByWindow: (e.max_shifts_by_window ?? {}) as Record<string, number>,
        roles: er.filter((x) => x.employee_id === e.id).map((x) => ({ role_id: x.role_id, primary: x.is_primary, level: (x.is_primary ? 1 : (x as { level?: number }).level ?? 2) as 1 | 2 | 3 })),
        prefs: prefs.filter((x) => x.employee_id === e.id).map((x) => ({ weekday: x.weekday, window_code: x.window_code, pref: x.pref as "never" | "always" | "avoid" })),
        // ferie approvate + turni già assegnati in altri locali: mai due posti nello stesso momento
        busy: [...leaves, ...other].filter((x) => x.employee_id === e.id).map((x) => ({ start: Date.parse(x.starts_at), end: Date.parse(x.ends_at) })) };
    });
    const toA = (s: Shift): AShift => ({ id: s.id, role_id: s.role_id, employee_id: s.employee_id, dept: s.roles?.department_id,
      weekday: daysBetween(wk, s.service_date) - 1, window_code: s.service_windows?.code ?? null, start: Date.parse(s.starts_at), end: Date.parse(s.ends_at) });
    const shifts = cur.map(toA).map((s, i) => (locked(cur[i]!.roles?.departments?.work_group_id) && !s.employee_id ? { ...s, role_id: "__locked" } : s));
    const history = prev.map((s) => ({ ...toA(s), weekday: daysBetween(wk, s.service_date) - 1 })).filter((s) => s.employee_id);
    const res = autoAssign(shifts, cands, withDefaults(locRow.schedule_rules), history);
    if (res.size) {
      const { error } = await supabase.rpc("batch_assign_shifts", { p_assignments: [...res].map(([id, employee_id]) => ({ id, employee_id })) });
      if (error) throw new Error(error.message);
    }
    return res.size;
  };
  const autoFill = () => run(async () => {
    const free = d!.shifts.filter((s) => !s.employee_id && !confirmed(s.roles?.departments?.work_group_id)).length;
    if (!free) { toast.info("Nessun turno libero da assegnare nelle settimane in bozza"); return; }
    const n = await assign(week);
    toast.success(`${n} turni assegnati${free - n ? `, ${free - n} restano liberi` : ""}`);
  });
  const confirm = (wg: string) => run(async () => {
    const ids = d!.shifts.filter((s) => s.roles?.departments?.work_group_id === wg).map((s) => s.id);
    if (ids.length) await must(supabase.from("shifts").update({ status: "published" }).in("id", ids));
    await must(supabase.from("schedule_weeks").upsert({ tenant_id: tenant.id, work_group_id: wg, week_start: week, status: "confirmed", confirmed_at: new Date().toISOString() }, { onConflict: "tenant_id,work_group_id,week_start" }));
  }, "Settimana confermata");
  const unlock = (wg: string, name: string) => run(async () => {
    if (!window.confirm(`Sbloccare la settimana di ${name}? Tornerà in bozza: potrai modificarla liberamente o rigenerarla.`)) throw new Error("Operazione annullata");
    await must(supabase.from("schedule_weeks").update({ status: "draft", confirmed_at: null, confirmed_by: null }).eq("tenant_id", tenant.id).eq("work_group_id", wg).eq("week_start", week));
    const ids = d!.shifts.filter((s) => s.roles?.departments?.work_group_id === wg).map((s) => s.id);
    if (ids.length) await must(supabase.from("shifts").update({ status: "draft" }).in("id", ids));
  }, "Settimana sbloccata: ora è in bozza");
  const [absence, setAbsence] = useState<Shift | null>(null);
  const markAbsence = (s: Shift, f: AbsenceForm) => run(async () => {
    const wg = s.roles?.departments?.work_group_id;
    const cents = Math.round(f.hours * 100);
    const debit = f.kind !== "malattia";
    if (debit && cents <= 0) throw new Error("Indica le ore da scalare");
    const who = d!.emps.find((e) => e.id === s.employee_id)?.full_name ?? "";
    const label = `${f.kind === "ferie" ? "Ferie" : f.kind === "permesso" ? "Permesso" : "Malattia"} turno ${s.service_date} ${hhmm(s.starts_at)}${f.note ? ` · ${f.note}` : ""}`;
    const action = f.free ? "update" : "delete";
    const patch = f.free ? { employee_id: null } : {};
    if (confirmed(wg)) {
      const { error } = await supabase.rpc("apply_shift_change", {
        p_tenant: tenant.id, p_action: action, p_shift_id: s.id, p_patch: patch as never, p_reason: f.kind, p_note: label,
        p_vacation_year: vacationYear(tenant.vacation_year_start_month),
        ...(debit ? { p_employee_id: s.employee_id!, p_debit_centihours: cents } : {}),
      });
      if (error) throw new Error(error.message);
    } else {
      if (debit) await must(supabase.from("leave_ledger").insert({ tenant_id: tenant.id, employee_id: s.employee_id!, leave_kind: f.kind as "ferie" | "permesso",
        vacation_year: vacationYear(tenant.vacation_year_start_month), kind: "usage", amount_centihours: -cents, note: label }));
      if (f.free) await must(supabase.from("shifts").update({ employee_id: null }).eq("id", s.id));
      else await must(supabase.from("shifts").delete().eq("id", s.id));
    }
    setAbsence(null);
    toast.success(`${who}: ${f.kind} registrato${f.free ? ", turno libero per un sostituto" : ""}`);
  });
  const change = (s: Shift, action: "update" | "delete", patch: { employee_id?: string | null; starts_at?: string; ends_at?: string } = {}) => run(async () => {
    const wg = s.roles?.departments?.work_group_id;
    if (!confirmed(wg)) {
      if (action === "delete") await must(supabase.from("shifts").delete().eq("id", s.id));
      else await must(supabase.from("shifts").update(patch).eq("id", s.id));
      return;
    }
    const leave = reason === "ferie" || reason === "permesso";
    if (leave && !s.employee_id) throw new Error("Per ferie o permesso il turno deve avere una persona assegnata");
    const mins = (new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60000;
    const { error } = await supabase.rpc("apply_shift_change", {
      p_tenant: tenant.id, p_action: action, p_shift_id: s.id, p_patch: patch as never, p_reason: reason, p_vacation_year: vacationYear(tenant.vacation_year_start_month),
      ...(note ? { p_note: note } : {}),
      ...(leave ? { p_employee_id: s.employee_id!, p_debit_centihours: Math.round(mins / 60 * 100) } : {}),
    });
    if (error) throw new Error(error.message);
  }, "Modifica registrata");
  const setTimes = (s: Shift, start: string, end: string) => {
    const t = toSpan(s.service_date, start, end);
    if (t.starts_at === new Date(s.starts_at).toISOString() && t.ends_at === new Date(s.ends_at).toISOString()) return;
    change(s, "update", t);
  };
  const addShift = (wg: string, day: string, f: NewShift) => run(async () => {
    const role = d!.roles.find((r) => r.id === f.role_id);
    const area = d!.areas.find((a) => a.department_id === role?.department_id);
    if (!role || !area) throw new Error("Scegli una mansione con un'area operativa configurata");
    if (!f.window_id) throw new Error("Scegli la fascia di servizio");
    const row = { location_id: loc!.id, service_window_id: f.window_id, area_id: area.id, role_id: role.id, service_date: day, ...toSpan(day, f.start, f.end) };
    if (!confirmed(wg)) { await must(supabase.from("shifts").insert({ ...row, tenant_id: tenant.id, status: "draft" })); return; }
    if (reason === "ferie" || reason === "permesso") throw new Error("Per aggiungere un turno in settimana confermata scegli il motivo Malattia o Altro");
    const { error } = await supabase.rpc("apply_shift_change", { p_tenant: tenant.id, p_action: "insert", p_shift_id: null as never, p_patch: row as never, p_reason: reason,
      p_vacation_year: vacationYear(tenant.vacation_year_start_month), ...(note ? { p_note: note } : {}) });
    if (error) throw new Error(error.message);
  }, "Turno aggiunto");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <LocationTabs locs={locs} value={loc?.id ?? null} onChange={setSel} />
        <div className="ml-auto flex items-center gap-2">
          <Button variant="ghost" size="icon" aria-label="Settimana precedente" onClick={() => setWeek(addDays(week, -7))}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="min-w-44 text-center font-medium text-foreground">{fmtDay(week)} – {fmtDay(addDays(week, 6))}</span>
          <Button variant="ghost" size="icon" aria-label="Settimana successiva" onClick={() => setWeek(addDays(week, 7))}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
        <Button onClick={generate} disabled={!loc}><Sparkles className="mr-2 h-4 w-4" />Genera questa settimana ({fmtDay(week)} – {fmtDay(addDays(week, 6))})</Button>
        <Button variant="secondary" onClick={autoFill} disabled={!d || groups.length === 0}><Wand2 className="mr-2 h-4 w-4" />Assegna persone automaticamente</Button>
        <p className="w-full text-sm text-muted-foreground">"Genera" ricrea la settimana mostrata in alto dalla settimana tipo aggiornata e assegna le persone a rotazione con le regole del locale, mansioni, preferenze, ore da contratto e ferie approvate. Le settimane già confermate non vengono toccate.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <div className="w-full">
          <h2 className="font-display text-lg text-foreground">Genera più settimane</h2>
          <p className="text-sm text-muted-foreground">Prima inserisci e approva ferie e permessi programmati in <Link to="/ferie" className="font-medium text-primary underline">Ferie e permessi</Link>: le persone assenti non verranno messe in turno.</p>
        </div>
        <label className="text-sm">Dalla settimana del<input type="date" className="mt-1 block h-9 rounded-md border bg-background px-2" value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} /></label>
        <label className="text-sm">Alla settimana del<input type="date" className="mt-1 block h-9 rounded-md border bg-background px-2" value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} /></label>
        <Button variant="secondary" onClick={generateRange} disabled={!loc || !!busy}><CalendarRange className="mr-2 h-4 w-4" />{busy || "Genera intervallo"}</Button>
      </div>
      {anyConfirmed && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/40 bg-accent/40 p-4 text-sm">
          <Lock className="h-4 w-4 text-primary" /><span className="font-medium text-foreground">Motivo delle modifiche alle settimane confermate:</span>
          <select aria-label="Motivo" className="h-8 rounded-md border bg-background px-2" value={reason} onChange={(e) => setReason(e.target.value as Reason)}>
            {REASONS.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
          </select>
          <input aria-label="Nota" placeholder="Nota (facoltativa)" className="h-8 flex-1 rounded-md border bg-background px-2" value={note} onChange={(e) => setNote(e.target.value)} />
          <span className="w-full text-xs text-muted-foreground">Ferie e permesso scalano dal saldo della persona tolta dal turno le ore del turno.</span>
        </div>
      )}
      {d && hasShifts && groups.length > 0 && groups.every((g) => confirmed(g.id)) && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/40 bg-card p-4">
          <span className="font-medium text-foreground">Tutti i reparti sono confermati.</span>
          <Link to="/stampa" search={{ loc: loc!.id, week }} className="ml-auto inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground">Stampa A4 e report ore</Link>
        </div>
      )}
      {d && !hasShifts && <p className="rounded-xl border border-dashed bg-card p-6 text-center text-muted-foreground">Nessun turno in questa settimana. Premi "Genera questa settimana" o genera un solo reparto con il pulsante del reparto.</p>}
      {d && groups.map((g) => {
        const isConf = confirmed(g.id);
        const shifts = d.shifts.filter((s) => s.roles?.departments?.work_group_id === g.id);
        const open = shifts.filter((s) => !s.employee_id).length;
        return (
          <section key={g.id} className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-2xl text-foreground">{g.name}</h2>
              <span className={cn("rounded-full px-3 py-0.5 text-xs font-semibold", isConf ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{isConf ? "Confermata" : "Bozza"}</span>
              {open > 0 && <span className="text-sm text-destructive">{open} turni senza persona</span>}
              {isConf && <div className="ml-auto flex gap-2">
                {shifts.length > 0 && <Button size="sm" variant="outline" onClick={() => setReport(g.id)}><FileText className="mr-2 h-3.5 w-3.5" />Report</Button>}
                <Button size="sm" variant="outline" onClick={() => unlock(g.id, g.name)}><Unlock className="mr-2 h-3.5 w-3.5" />Sblocca settimana</Button>
              </div>}
              {!isConf && <div className="ml-auto flex gap-2">
                <Button size="sm" variant="outline" onClick={() => generateGroup(g.id, g.name)}><RefreshCw className="mr-2 h-3.5 w-3.5" />Genera solo {g.name}</Button>
                {shifts.length > 0 && <Button size="sm" variant="outline" onClick={() => setReport(g.id)}><FileText className="mr-2 h-3.5 w-3.5" />Report</Button>}
                {shifts.length > 0 && <Button size="sm" onClick={() => confirm(g.id)}>Conferma settimana</Button>}
              </div>}
            </div>
            <div className="mt-4 overflow-x-auto pb-2"><div className="grid min-w-max grid-cols-[repeat(7,minmax(10.5rem,1fr))] gap-3">
              {WEEKDAYS.map((name, i) => {
                const day = addDays(week, i);
                const winIdx = (x: Shift) => { const k = d.wins.findIndex((w) => w.id === x.service_window_id); return k < 0 ? 999 : k; };
                const list = shifts.filter((s) => s.service_date === day).sort((a, b) => winIdx(a) - winIdx(b) || (a.roles?.sort_order ?? 100) - (b.roles?.sort_order ?? 100) || a.starts_at.localeCompare(b.starts_at));
                return (
                  <div key={day} className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{name.slice(0, 3)} {day.slice(8)}</p>
                    <div className="mt-2 space-y-2">
                      {list.length === 0 && <p className="text-xs text-muted-foreground">—</p>}
                      {list.map((s, idx) => {
                        const newWin = idx === 0 || list[idx - 1]?.service_window_id !== s.service_window_id;
                        const eligible = d.emps.filter((e) => d.er.some((x) => x.employee_id === e.id && x.role_id === s.role_id) && d.el.some((x) => x.employee_id === e.id));
                        return (
                          <div key={s.id}>{newWin && <p className={`text-[11px] font-semibold uppercase tracking-wide text-primary ${idx ? "mt-3 border-t border-border pt-2" : ""}`}>{s.service_windows?.label ?? "Senza fascia"}</p>}
                          <ShiftCard s={s} over={over.has(s.id)} day={name} eligible={eligible} onAssign={(eid) => change(s, "update", { employee_id: eid })}
                            onTimes={(a, b) => setTimes(s, a, b)} onDelete={() => change(s, "delete")} onAbsence={() => setAbsence(s)} /></div>
                        );
                      })}
                      <AddShift roles={d.roles.filter((r) => r.departments?.work_group_id === g.id)} wins={d.wins} onAdd={(f) => addShift(g.id, day, f)} />
                    </div>
                  </div>
                );
              })}
            </div></div>
          </section>
        );
      })}
      {d && absence && <AbsenceDialog s={absence} name={d.emps.find((e) => e.id === absence.employee_id)?.full_name ?? ""} onClose={() => setAbsence(null)} onSave={(f) => markAbsence(absence, f)} />}
      {d && report && (() => {
        const g = groups.find((x) => x.id === report);
        return (
          <WeekReport open loc={loc!.id} week={week} over={over} name={g?.name ?? ""} confirmedWeek={confirmed(report)} wins={d.wins} emps={d.emps}
            shifts={d.shifts.filter((s) => s.roles?.departments?.work_group_id === report)}
            onClose={() => setReport(null)} onConfirm={() => { confirm(report); setReport(null); }} />
        );
      })()}
    </div>
  );
}

function WeekReport({ open, loc, week, over, name, confirmedWeek, wins, emps, shifts, onClose, onConfirm }: { open: boolean; loc: string; week: string; over: Set<string>; name: string; confirmedWeek: boolean;
  wins: { id: string; label: string }[]; emps: { id: string; full_name: string }[]; shifts: Shift[]; onClose: () => void; onConfirm: () => void }) {
  const winIds = [...wins.map((w) => w.id), null];
  const winLabel = (id: string | null) => wins.find((w) => w.id === id)?.label ?? "Senza fascia";
  const usedWins = winIds.filter((id) => shifts.some((s) => (s.service_window_id ?? null) === id));
  const hrs = (m: number) => (m / 60).toLocaleString("it-IT", { maximumFractionDigits: 2 });
  const mins = (s: Shift) => (Date.parse(s.ends_at) - Date.parse(s.starts_at)) / 60000;
  const t = (iso: string) => new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  const people = emps.map((e) => ({ e, list: shifts.filter((s) => s.employee_id === e.id).sort((a, b) => a.starts_at.localeCompare(b.starts_at)) }))
    .filter((p) => p.list.length).sort((a, b) => a.e.full_name.localeCompare(b.e.full_name));
  const free = shifts.filter((s) => !s.employee_id);
  const gridRef = useRef<HTMLDivElement>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const [printing, setPrinting] = useState(false);
  const tm = (s: Shift) => (confirmedWeek || printing ? t(s.starts_at) : `${t(s.starts_at)}–${t(s.ends_at)}`);
  const doPrint = () => {
    setPrinting(true);
    document.body.classList.add("print-report");
    setTimeout(() => { window.print(); document.body.classList.remove("print-report"); setPrinting(false); }, 50);
  };
  const wd = (d: string) => String(WEEKDAYS[(new Date(d + "T12:00:00").getDay() + 6) % 7] ?? "").slice(0, 3);
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto xl:max-w-[min(92vw,1600px)]">
        <DialogHeader><DialogTitle className="font-display text-2xl">Report {name}</DialogTitle></DialogHeader>
        {free.length > 0 && <p className="text-sm text-destructive">{free.length} turni senza persona</p>}
        <ShareBar title={`${name} · Turni ${fmtDay(week)} – ${fmtDay(addDays(week, 6))}${confirmedWeek ? "" : " (bozza)"}`} getNode={() => gridRef.current}
          getText={() => people.map(({ e, list }) => `${e.full_name}: ${list.map((s) => `${wd(s.service_date)} ${tm(s)}`).join(", ")}`).join("\n")} />
        <div className="report-print space-y-3">
        <div className="overflow-x-auto">
          <div ref={gridRef} className="min-w-max bg-background p-2">
            <p className="mb-1 font-display text-lg">{name} · {fmtDay(week)} – {fmtDay(addDays(week, 6))}{confirmedWeek ? "" : " (bozza)"}</p>
            <table className="border-collapse text-xs">
              <thead><tr><th rowSpan={2} className="border p-1 text-left">Persona</th>{days.map((dd) => <th key={dd} colSpan={2} className="border p-1">{wd(dd)} {dd.slice(8)}</th>)}</tr>
                <tr>{days.map((dd) => [<th key={dd + "p"} className="border px-1 text-[10px] font-normal">Pranzo</th>, <th key={dd + "c"} className="border px-1 text-[10px] font-normal">Cena</th>])}</tr></thead>
              <tbody>{people.map(({ e, list }) => (
                <tr key={e.id}><td className="border p-1 font-medium whitespace-nowrap">{e.full_name}</td>
                  {days.flatMap((dd) => [false, true].map((ev) => <td key={dd + ev} className="border p-1 text-center align-top whitespace-nowrap">{list.filter((s) => s.service_date === dd && isEve(s.service_windows?.code, s.starts_at) === ev).map((s) =>
                    <div key={s.id} className={over.has(s.id) ? "font-semibold text-destructive" : undefined}>{tm(s)}</div>)}</td>))}
                </tr>))}</tbody>
            </table>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left text-xs uppercase text-muted-foreground">
              <th className="py-2 pr-3">Persona</th>
              {usedWins.map((id) => <th key={id ?? "none"} className="px-2 text-center">{winLabel(id)}</th>)}
              <th className="px-2 text-center">Turni</th><th className="px-2 text-right">Ore</th>
            </tr></thead>
            <tbody>
              {people.map(({ e, list }) => (
                <tr key={e.id} className="border-b align-top">
                  <td className="py-2 pr-3"><p className="font-medium">{e.full_name}</p>
                    {list.some((s) => over.has(s.id)) && <p className="text-xs font-semibold text-destructive">⚠ Oltre il limite di sere</p>}
                    <p className="text-xs text-muted-foreground">{list.map((s, i) => <span key={s.id} className={over.has(s.id) ? "font-semibold text-destructive" : undefined}>{i ? " · " : ""}{`${WEEKDAYS[(new Date(s.service_date + "T12:00:00").getDay() + 6) % 7]?.slice(0, 3)} ${winLabel(s.service_window_id ?? null)} ${tm(s)}`}{over.has(s.id) ? " ⚠" : ""}</span>)}</p></td>
                  {usedWins.map((id) => <td key={id ?? "none"} className="px-2 text-center">{list.filter((s) => (s.service_window_id ?? null) === id).length || "—"}</td>)}
                  <td className="px-2 text-center font-semibold">{list.length}</td>
                  <td className="px-2 text-right font-semibold">{hrs(list.reduce((a, s) => a + mins(s), 0))}</td>
                </tr>
              ))}
              {people.length === 0 && <tr><td className="py-4 text-muted-foreground" colSpan={usedWins.length + 3}>Nessuna persona assegnata.</td></tr>}
            </tbody>
          </table>
        </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2 print:hidden">
          <Link to="/stampa" search={{ loc, week }} className="inline-flex items-center rounded-md border px-3 py-2 text-sm">Anteprima di stampa</Link>
          <Button variant="outline" onClick={onClose}><Pencil className="mr-2 h-3.5 w-3.5" />Torna a modificare</Button>
          {!confirmedWeek && <Button onClick={onConfirm}>Conferma settimana</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Pranzo o cena: dalla fascia, altrimenti dall'ora di entrata (dalle 17 è cena). */
function isEve(code: string | null | undefined, startIso: string) {
  if (code) return ["cena", "dopocena", "aperitivo"].includes(code);
  return new Date(startIso).getHours() >= 17;
}

function fmtDay(iso: string) { return new Date(iso + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" }); }

type AbsenceForm = { kind: "permesso" | "ferie" | "malattia"; hours: number; note: string; free: boolean };
function AbsenceDialog({ s, name, onClose, onSave }: { s: Shift; name: string; onClose: () => void; onSave: (f: AbsenceForm) => void }) {
  const full = Math.round((Date.parse(s.ends_at) - Date.parse(s.starts_at)) / 36000) / 100;
  const [f, setF] = useState<AbsenceForm>({ kind: "permesso", hours: full, note: "", free: true });
  const cls = "h-9 w-full rounded-md border bg-background px-2 text-sm";
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle className="font-display text-2xl">Assenza sul turno</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">{name} · {s.service_date.split("-").reverse().join("/")} · {s.service_windows?.label} {hhmm(s.starts_at)}–{hhmm(s.ends_at)} · {s.roles?.name}</p>
        <label className="text-sm font-medium">Tipo
          <select className={cls} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as AbsenceForm["kind"] })}>
            <option value="permesso">Permesso</option><option value="ferie">Ferie</option><option value="malattia">Malattia (non scala ore)</option>
          </select></label>
        {f.kind !== "malattia" && <label className="text-sm font-medium">Ore da scalare dal saldo
          <input type="number" step="0.25" min="0.25" className={cls} value={f.hours} onChange={(e) => setF({ ...f, hours: Number(e.target.value) })} />
          <span className="text-xs font-normal text-muted-foreground">Durata del turno: {full.toLocaleString("it-IT")} h. Riducile se il permesso è parziale.</span></label>}
        <label className="text-sm font-medium">Nota
          <input className={cls} placeholder="Es. visita medica" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
        <div className="space-y-1 text-sm">
          <label className="flex items-center gap-2"><input type="radio" checked={f.free} onChange={() => setF({ ...f, free: true })} />Lascia il turno libero per un sostituto</label>
          <label className="flex items-center gap-2"><input type="radio" checked={!f.free} onChange={() => setF({ ...f, free: false })} />Elimina il turno (non serve sostituire)</label>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Annulla</Button>
          <Button onClick={() => onSave(f)}>Registra</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ShiftCard({ s, over, day, eligible, onAssign, onTimes, onDelete, onAbsence }: { s: Shift; over?: boolean; day: string; eligible: { id: string; full_name: string }[];
  onAssign: (eid: string | null) => void; onTimes: (a: string, b: string) => void; onDelete: () => void; onAbsence: () => void }) {
  const [edit, setEdit] = useState(false);
  return (
    <div className={cn("rounded-md border p-2.5 text-sm", s.employee_id ? "bg-background" : "border-destructive/50 bg-destructive/5", over && "border-2 border-destructive bg-destructive/10", edit && "ring-2 ring-primary")}>
      <div className="flex items-center justify-between gap-1">
        {edit ? <TimeRange key={s.starts_at + s.ends_at} start={hhmm(s.starts_at)} end={hhmm(s.ends_at)} onSave={onTimes} />
          : <span className="font-semibold text-foreground">{hhmm(s.starts_at)}–{hhmm(s.ends_at)}</span>}
        <button aria-label={edit ? "Chiudi modifica" : "Modifica turno"} className={cn("rounded p-1.5 hover:bg-muted", edit ? "text-primary" : "text-muted-foreground")} onClick={() => setEdit(!edit)}>
          <Pencil className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">{s.service_windows?.label} · {s.roles?.name}</p>
      {over && <p className="mt-0.5 text-xs font-semibold text-destructive" title="La persona supera il limite di sere a settimana: usato solo perché nessun altro era disponibile">⚠ Oltre limite sere</p>}
      <select aria-label={`Persona ${s.roles?.name} ${day}`} className="mt-1.5 h-8 w-full rounded border bg-card px-1.5 text-sm" value={s.employee_id ?? ""}
        onChange={(e) => onAssign(e.target.value || null)}>
        <option value="">— libero —</option>
        {eligible.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
      </select>
      {s.employee_id && (
        <button className="mt-1.5 flex w-full items-center justify-center gap-1 rounded border py-1 text-xs text-muted-foreground hover:bg-muted hover:text-primary" onClick={onAbsence}>
          <UserMinus className="h-3.5 w-3.5" />Permesso / assenza
        </button>
      )}
      {edit && (
        <button className="mt-2 flex w-full items-center justify-center gap-1 rounded border border-destructive/50 py-1 text-xs text-destructive hover:bg-destructive/10" onClick={onDelete}>
          <Trash2 className="h-3.5 w-3.5" />Elimina turno
        </button>
      )}
    </div>
  );
}

type NewShift = { role_id: string; window_id: string; start: string; end: string };
/** Converte orari locali in istanti; se la fine è prima dell'inizio passa al giorno dopo. */
function toSpan(day: string, start: string, end: string) {
  const a = new Date(`${day}T${start}:00`), b = new Date(`${day}T${end}:00`);
  if (b <= a) b.setDate(b.getDate() + 1);
  return { starts_at: a.toISOString(), ends_at: b.toISOString() };
}
function TimeRange({ start, end, onSave }: { start: string; end: string; onSave: (a: string, b: string) => void }) {
  const [a, setA] = useState(start), [b, setB] = useState(end);
  const cls = "h-8 w-[4.4rem] rounded border bg-card px-1 text-sm font-semibold text-foreground";
  return (
    <span className="flex items-center gap-0.5">
      <input type="time" aria-label="Ora di entrata" className={cls} value={a} onChange={(e) => setA(e.target.value)} onBlur={() => a && b && onSave(a, b)} />
      <span>–</span>
      <input type="time" aria-label="Ora di uscita" className={cls} value={b} onChange={(e) => setB(e.target.value)} onBlur={() => a && b && onSave(a, b)} />
    </span>
  );
}
function AddShift({ roles, wins, onAdd }: { roles: { id: string; name: string }[]; wins: { id: string; label: string }[]; onAdd: (f: NewShift) => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<NewShift>({ role_id: "", window_id: "", start: "12:00", end: "15:00" });
  if (!open) return <button className="flex w-full items-center justify-center gap-1 rounded-md border border-dashed py-1 text-xs text-muted-foreground hover:text-primary" onClick={() => setOpen(true)}><Plus className="h-3 w-3" />Turno</button>;
  const sel = "w-full rounded border bg-card px-1 py-0.5";
  return (
    <div className="space-y-1 rounded-md border bg-background p-2 text-xs">
      <select aria-label="Mansione" className={sel} value={f.role_id} onChange={(e) => setF({ ...f, role_id: e.target.value })}>
        <option value="">Mansione…</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
      <select aria-label="Fascia" className={sel} value={f.window_id} onChange={(e) => setF({ ...f, window_id: e.target.value })}>
        <option value="">Fascia…</option>{wins.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
      </select>
      <div className="flex gap-1">
        <input type="time" aria-label="Entrata" className={sel} value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
        <input type="time" aria-label="Uscita" className={sel} value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
      </div>
      <div className="flex gap-1">
        <Button size="sm" className="h-7 flex-1" disabled={!f.role_id || !f.window_id} onClick={() => { onAdd(f); setOpen(false); }}>Aggiungi</Button>
        <Button size="sm" variant="ghost" className="h-7" onClick={() => setOpen(false)}>Annulla</Button>
      </div>
    </div>
  );
}
