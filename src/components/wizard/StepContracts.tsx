import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { PRESET_CONTRACTS, slugify } from "@/lib/presets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Tenant } from "@/routes/wizard";
import { StepCard } from "./StepCard";

type CP = { id: string; code: string; name: string; max_daily_minutes: number | null; max_weekly_minutes: number | null; min_rest_minutes: number };
const h = (m: number | null) => (m == null ? "" : String(m / 60));
const m = (v: string) => (v.trim() === "" ? null : Math.round(Number(v.replace(",", ".")) * 60));

export function StepContracts({ tenant, onDone }: { tenant: Tenant; onDone: () => void }) {
  const qc = useQueryClient();
  const key = ["contract_profiles", tenant.id];
  const q = useQuery({ queryKey: key, queryFn: () => must(supabase.from("contract_profiles").select("id,code,name,max_daily_minutes,max_weekly_minutes,min_rest_minutes").eq("tenant_id", tenant.id).order("name")) as Promise<CP[]> });
  const run = async (f: () => Promise<unknown>) => { try { await f(); await qc.invalidateQueries({ queryKey: key }); } catch (e) { toast.error((e as Error).message); } };
  const list = q.data ?? [];
  const [name, setName] = useState("");
  const applyPreset = () => run(() => must(supabase.from("contract_profiles").insert(
    PRESET_CONTRACTS.filter((p) => !list.some((c) => c.code === p.code)).map((p) => ({ tenant_id: tenant.id, ...p })))));
  const save = (c: CP, patch: Partial<CP>) => run(() => must(supabase.from("contract_profiles").update(patch).eq("id", c.id)));

  return (
    <div className="space-y-6">
      <StepCard title="Contratti e regole" hint="Profili orari usati per i controlli dei turni: ore massime al giorno e alla settimana, riposo minimo tra due turni. Da verificare con il consulente del lavoro.">
        {list.length === 0 && <Button variant="secondary" className="mb-4" onClick={applyPreset}>Usa i profili tipici della ristorazione</Button>}
        <div className="space-y-2">
          {list.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-lg border bg-background px-4 py-2">
              <span className="w-48 font-medium text-foreground">{c.name}</span>
              <Num label={`Ore max giorno ${c.name}`} title="max/giorno" v={h(c.max_daily_minutes)} onSave={(v) => save(c, { max_daily_minutes: m(v) })} />
              <Num label={`Ore max settimana ${c.name}`} title="max/settimana" v={h(c.max_weekly_minutes)} onSave={(v) => save(c, { max_weekly_minutes: m(v) })} />
              <Num label={`Riposo minimo ${c.name}`} title="riposo min" v={h(c.min_rest_minutes)} onSave={(v) => save(c, { min_rest_minutes: m(v) ?? 660 })} />
              <Button variant="ghost" size="icon" className="ml-auto" aria-label={`Elimina ${c.name}`} onClick={() => run(() => must(supabase.from("contract_profiles").delete().eq("id", c.id)))}><X className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return;
          run(() => must(supabase.from("contract_profiles").insert({ tenant_id: tenant.id, code: slugify(name), name: name.trim(), max_weekly_minutes: 2400, max_daily_minutes: 600, min_rest_minutes: 660 }))); setName(""); }}>
          <Input aria-label="Nuovo profilo" placeholder="Nuovo profilo contrattuale" value={name} onChange={(e) => setName(e.target.value)} className="max-w-xs" />
          <Button type="submit" variant="secondary"><Plus className="mr-1 h-4 w-4" />Aggiungi</Button>
        </form>
      </StepCard>
      <div className="flex justify-end"><Button onClick={onDone} disabled={list.length === 0}>Salva e continua</Button></div>
    </div>
  );
}

function Num({ label, title, v, onSave }: { label: string; title: string; v: string; onSave: (v: string) => void }) {
  const [val, setVal] = useState(v);
  return (
    <label className="flex items-center gap-1 text-xs text-muted-foreground">
      <Input aria-label={label} inputMode="decimal" className="h-8 w-16" value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => val !== v && onSave(val)} />
      h {title}
    </label>
  );
}
