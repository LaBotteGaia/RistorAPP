import { supabase } from "@/integrations/supabase/client";

/** Pagina di atterraggio dopo l'accesso: planning se il wizard è completato, altrimenti wizard. */
export async function landingPath(): Promise<"/planning" | "/wizard"> {
  const { data } = await supabase.from("tenants").select("setup_step").order("created_at").limit(1);
  return (data?.[0]?.setup_step ?? 1) > 6 ? "/planning" : "/wizard";
}
