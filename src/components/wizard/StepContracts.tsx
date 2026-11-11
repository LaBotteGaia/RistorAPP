import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { CCNL_OPTIONS } from "@/lib/presets";
import { Button } from "@/components/ui/button";
import type { Tenant } from "@/routes/wizard";
import { StepCard } from "./StepCard";
import { useLocations } from "./LocationTabs";

export function StepContracts({ tenant, onDone }: { tenant: Tenant; onDone: () => void }) {
  const qc = useQueryClient();
  const locs = (useLocations(tenant.id).data ?? []) as { id: string; name: string; ccnl?: string }[];
  const setCcnl = async (id: string, ccnl: string) => {
    try { await must(supabase.from("locations").update({ ccnl }).eq("id", id)); await qc.invalidateQueries({ queryKey: ["locations", tenant.id] }); }
    catch (e) { toast.error((e as Error).message); }
  };
  return (
    <div className="space-y-6">
      <StepCard title="Contratto nazionale" hint="Per ogni locale scegli il CCNL applicato. Inquadramento e ore settimanali si impostano poi sulla scheda di ogni persona.">
        <div className="space-y-2">
          {locs.map((l) => (
            <label key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background px-4 py-3">
              <span className="font-medium text-foreground">{l.name}</span>
              <select aria-label={`CCNL ${l.name}`} className="h-9 rounded-md border bg-card px-3 text-sm" value={l.ccnl ?? "turismo"} onChange={(e) => setCcnl(l.id, e.target.value)}>
                {CCNL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          ))}
        </div>
      </StepCard>
      <div className="flex justify-end"><Button onClick={onDone}>Salva e continua</Button></div>
    </div>
  );
}
