import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Save, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { applyTemplate, snapshotLocation, type TemplatePayload } from "@/lib/templates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StepCard } from "./StepCard";
import type { Loc } from "./LocationTabs";

export function TemplatesCard({ tenantId, loc }: { tenantId: string; loc: Loc }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["templates", tenantId],
    queryFn: () => must(supabase.from("location_templates").select("id,name,payload").eq("tenant_id", tenantId).order("name")),
  });
  async function go(f: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try { await f(); await qc.invalidateQueries(); toast.success(ok); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <StepCard title="Modelli del gruppo" hint={`Salva la configurazione di ${loc.name} (gruppi, aree, fasce, mansioni con orari, settimana tipo) e riusala sugli altri locali. Applicando un modello si aggiunge solo ciò che manca.`}>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (!n) return;
        go(async () => { const payload = await snapshotLocation(loc.id);
          await must(supabase.from("location_templates").upsert({ tenant_id: tenantId, name: n, payload }, { onConflict: "tenant_id,name" })); setName(""); }, `Modello "${n}" salvato`); }}>
        <Input aria-label="Nome modello" placeholder="Nome del modello, es. Pizzeria estate" className="max-w-xs" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={busy}><Save className="mr-1 h-4 w-4" />Salva {loc.name} come modello</Button>
      </form>
      {(q.data ?? []).length > 0 && (
        <div className="mt-4 space-y-2">
          {q.data!.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-3 rounded-lg border bg-background px-4 py-2">
              <span className="font-medium text-foreground">{t.name}</span>
              <Button size="sm" className="ml-auto" disabled={busy}
                onClick={() => go(() => applyTemplate(tenantId, loc.id, t.payload as unknown as TemplatePayload), `Modello applicato a ${loc.name}`)}>Applica a {loc.name}</Button>
              <Button variant="ghost" size="icon" aria-label={`Elimina modello ${t.name}`} disabled={busy}
                onClick={() => go(() => must(supabase.from("location_templates").delete().eq("id", t.id)), "Modello eliminato")}><X className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
      )}
    </StepCard>
  );
}
