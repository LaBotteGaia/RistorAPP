import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Lock, Sparkles, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { WEEKDAYS, vacationYear } from "@/lib/presets";
import { addDays, mondayOf } from "@/lib/week";
import { AppShell } from "@/components/app/AppShell";
import { LocationTabs, useLocations } from "@/components/wizard/LocationTabs";
import { Button } from "@/components/ui/button";
import type { Tenant } from "@/routes/wizard";
import { cn } from "@/lib/utils";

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
  component: () => <AppShell title="Planning turni">{(t) => <Planning tenant={t} />}</AppShell>,
});

type Shift = { id: string; role_id: string; employee_id: string | null; service_date: string; starts_at: string; ends_at: string; status: string;
  roles: { name: string; departments: { name: string; work_group_id: string } | null } | null; service_windows: { label: string } | null };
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
  const key = ["planning", loc?.id, week];
  const q = useQuery({
    queryKey: key, enabled: !!loc,
    queryFn: async () => {
      const [shifts, emps, er, el, weeks, wgs] = await Promise.all([
        must(supabase.from("shifts").select("id,role_id,employee_id,service_date,starts_at,ends_at,status,roles(name,departments(name,work_group_id)),service_windows(label)")
          .eq("location_id", loc!.id).gte("service_date", week).lte("service_date", addDays(week, 6)).neq("status", "cancelled").order("starts_at")),
        must(supabase.from("employees").select("id,full_name").eq("tenant_id", tenant.id).eq("active", true).order("full_name")),
        must(supabase.from("employee_roles").select("employee_id,role_id").eq("tenant_id", tenant.id)),
        must(supabase.from("employee_locations").select("employee_id,location_id").eq("location_id", loc!.id)),
        must(supabase.from("schedule_weeks").select("work_group_id,status").eq("tenant_id", tenant.id).eq("week_start", week)),
        must(supabase.from("work_groups").select("id,name").eq("tenant_id", tenant.id).order("sort_order")),
      ]);
      return { shifts: shifts as unknown as Shift[], emps: emps as { id: string; full_name: string }[], er: er as { employee_id: string; role_id: string }[],
        el: el as { employee_id: string }[], weeks: weeks as { work_group_id: string; status: string }[], wgs: wgs as { id: string; name: string }[] };
    },
  });
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) toast.success(ok); await qc.invalidateQueries({ queryKey: ["planning"] }); } catch (e) { toast.error((e as Error).message); } };

  const d = q.data;
  const confirmed = (wg?: string) => !!d?.weeks.some((w) => w.work_group_id === wg && w.status === "confirmed");
  const groups = d ? d.wgs.filter((g) => d.shifts.some((s) => s.roles?.departments?.work_group_id === g.id)) : [];
  const anyConfirmed = groups.some((g) => confirmed(g.id));

  const generate = () => run(async () => {
    const { data, error } = await supabase.rpc("generate_week", { p_location: loc!.id, p_week_start: week });
    if (error) throw new Error(error.message);
    toast.success(`${data} turni creati dalla settimana tipo`);
  });
  const confirm = (wg: string) => run(async () => {
    const ids = d!.shifts.filter((s) => s.roles?.departments?.work_group_id === wg).map((s) => s.id);
    if (ids.length) await must(supabase.from("shifts").update({ status: "published" }).in("id", ids));
    await must(supabase.from("schedule_weeks").upsert({ tenant_id: tenant.id, work_group_id: wg, week_start: week, status: "confirmed", confirmed_at: new Date().toISOString() }, { onConflict: "tenant_id,work_group_id,week_start" }));
  }, "Settimana confermata");
  const change = (s: Shift, action: "update" | "delete", patch: Record<string, unknown> = {}) => run(async () => {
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
      p_tenant: tenant.id, p_action: action, p_shift_id: s.id, p_patch: patch as never, p_reason: reason, p_note: note || undefined,
      p_employee_id: leave ? s.employee_id! : undefined, p_debit_centihours: leave ? Math.round(mins / 60 * 100) : undefined,
      p_vacation_year: vacationYear(tenant.vacation_year_start_month),
    });
    if (error) throw new Error(error.message);
  }, "Modifica registrata");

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
        <Button onClick={generate} disabled={!loc}><Sparkles className="mr-2 h-4 w-4" />Genera dalla settimana tipo</Button>
        <p className="text-sm text-muted-foreground">Ricrea le bozze dei gruppi non ancora confermati. Le settimane confermate non vengono toccate.</p>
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
      {d && groups.length === 0 && <p className="rounded-xl border border-dashed bg-card p-10 text-center text-muted-foreground">Nessun turno in questa settimana. Premi "Genera dalla settimana tipo".</p>}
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
              {!isConf && <Button className="ml-auto" size="sm" onClick={() => confirm(g.id)}>Conferma settimana</Button>}
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-7">
              {WEEKDAYS.map((name, i) => {
                const day = addDays(week, i);
                const list = shifts.filter((s) => s.service_date === day);
                return (
                  <div key={day} className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{name.slice(0, 3)} {day.slice(8)}</p>
                    <div className="mt-2 space-y-2">
                      {list.length === 0 && <p className="text-xs text-muted-foreground">—</p>}
                      {list.map((s) => {
                        const eligible = d.emps.filter((e) => d.er.some((x) => x.employee_id === e.id && x.role_id === s.role_id) && d.el.some((x) => x.employee_id === e.id));
                        return (
                          <div key={s.id} className={cn("rounded-md border p-2 text-xs", s.employee_id ? "bg-background" : "border-destructive/50 bg-destructive/5")}>
                            <div className="flex items-start justify-between gap-1">
                              <span className="font-semibold text-foreground">{hhmm(s.starts_at)}–{hhmm(s.ends_at)}</span>
                              <button aria-label="Elimina turno" className="text-muted-foreground hover:text-destructive" onClick={() => change(s, "delete")}><Trash2 className="h-3.5 w-3.5" /></button>
                            </div>
                            <p className="text-muted-foreground">{s.service_windows?.label} · {s.roles?.name}</p>
                            <select aria-label={`Persona ${s.roles?.name} ${name}`} className="mt-1 w-full rounded border bg-card px-1 py-0.5" value={s.employee_id ?? ""}
                              onChange={(e) => change(s, "update", { employee_id: e.target.value || null })}>
                              <option value="">— libero —</option>
                              {eligible.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function fmtDay(iso: string) { return new Date(iso + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" }); }
