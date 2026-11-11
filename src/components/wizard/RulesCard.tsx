import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { EVENING, eveningCapacityNeed, withDefaults, type ScheduleRules } from "@/lib/autoassign";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StepCard } from "./StepCard";
import type { Loc } from "./LocationTabs";

type BoolKey = "noCloseOpen" | "fairWeekends" | "rotate" | "weekendOff" | "balanceRemaining" | "noSplitKeyEvening";
type NumKey = "minRestHours" | "maxDaysInRow" | "maxShiftsPerDay" | "minDaysOff" | "marginHours";
const BOOLS: { k: BoolKey; l: string; h: string }[] = [
  { k: "noCloseOpen", l: "Chi chiude non apre", h: "Chi ha fatto l'ultimo turno del giorno non entra nel primo turno del giorno dopo (es. venerdì sera → niente apertura del sabato)." },
  { k: "fairWeekends", l: "Fine settimana a turno", h: "Venerdì sera, sabato e domenica vengono distribuiti in modo equo tra le persone." },
  { k: "weekendOff", l: "Giorno libero nel fine settimana", h: "Quando possibile il giorno libero cade di sabato o domenica, a turno tra le persone e tenendo conto della settimana prima." },
  { k: "balanceRemaining", l: "Precedenza a chi ha più ore da svolgere", h: "A ogni turno libero entra prima chi ha più ore da contratto ancora da coprire in quella settimana." },
  { k: "noSplitKeyEvening", l: "Niente spezzato per le figure chiave", h: "Chi copre una figura chiave la sera non fa anche il pranzo dello stesso giorno." },
  { k: "rotate", l: "Rotazione settimanale", h: "Evita di dare a una persona lo stesso giorno e la stessa fascia della settimana precedente." },
];
const NUMS: { k: NumKey; l: string; h: string; max: number }[] = [
  { k: "minRestHours", l: "Riposo minimo tra due turni (ore)", h: "Tra la fine di un turno e l'inizio del successivo, in giorni diversi. 0 = nessun controllo.", max: 24 },
  { k: "maxDaysInRow", l: "Giorni consecutivi massimi", h: "Oltre questo numero la persona riposa. 0 = nessun limite.", max: 13 },
  { k: "minDaysOff", l: "Giorni liberi interi a settimana", h: "Oltre al giorno di chiusura del locale. 0 = nessun controllo.", max: 3 },
  { k: "marginHours", l: "Margine ore libere sui contratti fissi", h: "Ore del contratto non assegnate, per le uscite che variano. Personalizzabile nella scheda di ogni persona. Non vale per chiamata e collaboratori.", max: 10 },
  { k: "maxShiftsPerDay", l: "Turni massimi nello stesso giorno", h: "1 = niente turno spezzato (pranzo e cena).", max: 3 },
];

export function RulesCard({ loc }: { loc: Loc }) {
  const qc = useQueryClient();
  const key = ["schedule_rules", loc.id];
  const q = useQuery({ queryKey: key, queryFn: async () => withDefaults((await must(supabase.from("locations").select("schedule_rules").eq("id", loc.id).single())).schedule_rules) });
  const save = async (patch: Partial<ScheduleRules>) => {
    try { await must(supabase.from("locations").update({ schedule_rules: { ...q.data, ...patch } }).eq("id", loc.id)); await qc.invalidateQueries({ queryKey: key }); }
    catch (e) { toast.error((e as Error).message); }
  };
  const r = q.data;
  return (
    <StepCard title={`Regole dei calendari · ${loc.name}`} hint="Applicate quando il planning assegna le persone in automatico. Le preferenze 'mai' delle persone valgono sempre.">
      {!r ? <p className="text-muted-foreground">Caricamento…</p> : (
        <div className="grid gap-4 md:grid-cols-2">
          {BOOLS.map((b) => (
            <label key={b.k} className="flex items-start gap-3 rounded-lg border bg-background p-4">
              <Switch checked={r[b.k]} onCheckedChange={(v) => save({ [b.k]: v })} className="mt-0.5" />
              <span><span className="block font-medium text-foreground">{b.l}</span><span className="text-sm text-muted-foreground">{b.h}</span></span>
            </label>
          ))}
          {NUMS.map((n) => (
            <label key={n.k} className="flex items-start gap-3 rounded-lg border bg-background p-4">
              <Input type="number" min={0} max={n.max} defaultValue={r[n.k]} className="w-20" aria-label={n.l}
                onBlur={(e) => { const v = Math.max(0, Math.min(n.max, Number(e.target.value) || 0)); if (v !== r[n.k]) save({ [n.k]: v }); }} />
              <span><span className="block font-medium text-foreground">{n.l}</span><span className="text-sm text-muted-foreground">{n.h}</span></span>
            </label>
          ))}
        </div>
      )}
      {r && <KeyRoles loc={loc} r={r} save={save} />}
    </StepCard>
  );
}

function KeyRoles({ loc, r, save }: { loc: Loc; r: ScheduleRules; save: (p: Partial<ScheduleRules>) => Promise<void> }) {
  const q = useQuery({
    queryKey: ["key_roles_info", loc.id],
    queryFn: async () => {
      const [roles, er, slots] = await Promise.all([
        must(supabase.from("roles").select("id,name,sort_order,departments(name)").eq("location_id", loc.id).is("archived_at", null).order("sort_order")),
        must(supabase.from("employee_roles").select("role_id,is_primary,employees!inner(active)").eq("employees.active", true)),
        must(supabase.from("department_day_slots").select("role_id,weekday,start_time,service_windows(code)").eq("location_id", loc.id)),
      ]);
      return roles.map((ro) => {
        const eves = new Set(slots.filter((s) => s.role_id === ro.id && ((s.service_windows?.code && EVENING.has(s.service_windows.code)) || s.start_time >= "17:00")).map((s) => s.weekday));
        return { id: ro.id, name: ro.name, dept: ro.departments?.name ?? "", primary: er.filter((x) => x.role_id === ro.id && x.is_primary).length,
          backup: er.filter((x) => x.role_id === ro.id && !x.is_primary).length, evenings: eves.size };
      });
    },
  });
  const setKey = (id: string, on: boolean, maxEvenings = 3) => {
    const k = { ...r.keyRoles };
    if (on) k[id] = { maxEvenings }; else delete k[id];
    return save({ keyRoles: k });
  };
  return (
    <div className="mt-6">
      <h3 className="font-display text-lg text-foreground">Figure chiave e presidi</h3>
      <p className="mb-3 text-sm text-muted-foreground">Le mansioni chiave vengono coperte per prime su ogni turno: prima chi le ha come mansione principale, poi chi le ha come secondaria.</p>
      {!q.data ? <p className="text-muted-foreground">Caricamento…</p> : (
        <div className="divide-y rounded-lg border bg-background">
          {q.data.map((ro) => {
            const kr = r.keyRoles[ro.id];
            const need = kr ? eveningCapacityNeed(ro.evenings, kr.maxEvenings) : 0;
            const have = ro.primary + ro.backup;
            return (
              <div key={ro.id} className="flex flex-wrap items-center gap-3 p-3">
                <Switch checked={!!kr} onCheckedChange={(v) => setKey(ro.id, v)} aria-label={`Figura chiave ${ro.name}`} />
                <div className="min-w-40 flex-1">
                  <div className="font-medium text-foreground">{ro.name} <span className="text-sm font-normal text-muted-foreground">· {ro.dept}</span></div>
                  <div className="text-xs text-muted-foreground">{ro.primary} principali, {ro.backup} di riserva · {ro.evenings} sere aperte nella settimana tipo</div>
                </div>
                {kr && (
                  <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    Max sere a settimana
                    <Input key={kr.maxEvenings} type="number" min={0} max={7} defaultValue={kr.maxEvenings} className="w-16"
                      onBlur={(e) => { const v = Math.max(0, Math.min(7, Number(e.target.value) || 0)); if (v !== kr.maxEvenings) setKey(ro.id, true, v); }} />
                  </label>
                )}
                {kr && need > have && (
                  <p className="w-full rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    Per coprire {ro.evenings} sere con il limite di {kr.maxEvenings} servono almeno {need} persone idonee: ora ce ne sono {have}.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
