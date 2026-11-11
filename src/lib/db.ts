import { supabase } from "@/integrations/supabase/client";

export async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return (data ?? []) as NonNullable<T>;
}

export async function latestVersionId(locationId: string): Promise<string> {
  const rows = await must(
    supabase.from("location_config_versions").select("id").eq("location_id", locationId)
      .order("effective_from", { ascending: false }).limit(1),
  );
  if (!rows[0]) throw new Error("Versione di configurazione mancante");
  return rows[0].id;
}
