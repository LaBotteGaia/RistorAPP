import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import type { LocationKind } from "@/lib/presets";
import { cn } from "@/lib/utils";

export type Loc = { id: string; name: string; kind: LocationKind };

export function useLocations(tenantId: string) {
  return useQuery({
    queryKey: ["locations", tenantId], staleTime: 5 * 60_000,
    queryFn: () => must(supabase.from("locations").select("id,name,address,kind,ccnl").eq("tenant_id", tenantId).order("created_at")) as Promise<(Loc & { address: string | null })[]>,
  });
}

export function LocationTabs({ locs, value, onChange }: { locs: Loc[]; value: string | null; onChange: (id: string) => void }) {
  return (
    <div role="tablist" className="flex flex-wrap gap-2">
      {locs.map((l) => (
        <button key={l.id} role="tab" aria-selected={value === l.id} onClick={() => onChange(l.id)}
          className={cn("rounded-full border px-4 py-1.5 text-sm", value === l.id ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}>
          {l.name}
        </button>
      ))}
    </div>
  );
}
