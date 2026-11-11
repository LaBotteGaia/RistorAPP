import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { withDefaults, type ScheduleRules } from "@/lib/autoassign";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StepCard } from "./StepCard";
import type { Loc } from "./LocationTabs";

type BoolKey = "noCloseOpen" | "fairWeekends" | "rotate" | "weekendOff";
type NumKey = "minRestHours" | "maxDaysInRow" | "maxShiftsPerDay" | "minDaysOff";
const BOOLS: { k: BoolKey; l: string; h: string }[] = [
  { k: "noCloseOpen", l: "Chi chiude non apre", h: "Chi ha fatto l'ultimo turno del giorno non entra nel primo turno del giorno dopo (es. venerdì sera → niente apertura del sabato)." },
  { k: "fairWeekends", l: "Fine settimana a turno", h: "Venerdì sera, sabato e domenica vengono distribuiti in modo equo tra le persone." },
  { k: "weekendOff", l: "Giorno libero nel fine settimana", h: "Quando possibile il giorno libero cade di sabato o domenica, a turno tra le persone e tenendo conto della settimana prima." },
  { k: "rotate", l: "Rotazione settimanale", h: "Evita di dare a una persona lo stesso giorno e la stessa fascia della settimana precedente." },
];
const NUMS: { k: NumKey; l: string; h: string; max: number }[] = [
  { k: "minRestHours", l: "Riposo minimo tra due turni (ore)", h: "Tra la fine di un turno e l'inizio del successivo, in giorni diversi. 0 = nessun controllo.", max: 24 },
  { k: "maxDaysInRow", l: "Giorni consecutivi massimi", h: "Oltre questo numero la persona riposa. 0 = nessun limite.", max: 13 },
  { k: "minDaysOff", l: "Giorni liberi interi a settimana", h: "Oltre al giorno di chiusura del locale. 0 = nessun controllo.", max: 3 },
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
    </StepCard>
  );
}
