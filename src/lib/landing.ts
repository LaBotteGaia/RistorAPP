import { supabase } from "@/integrations/supabase/client";

export type MemberRole = "owner" | "manager" | "responsabile" | "employee";

/** Ruolo dell'utente collegato nel primo ristorante a cui appartiene. */
export async function myRole(): Promise<MemberRole | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data } = await supabase.from("tenant_members").select("role").eq("user_id", u.user.id).limit(1);
  return (data?.[0]?.role as MemberRole | undefined) ?? null;
}

/** Pagina di atterraggio: area personale per i dipendenti, planning se il wizard è completato, altrimenti wizard. */
export async function landingPath(): Promise<"/planning" | "/wizard" | "/me"> {
  if ((await myRole()) === "employee") return "/me";
  const { data } = await supabase.from("tenants").select("setup_step").order("created_at").limit(1);
  return (data?.[0]?.setup_step ?? 1) > 6 ? "/planning" : "/wizard";
}

/** Timbratura iniziata prima dell'accesso: torna alla pagina del QR. */
export function takeScanReturn(): string | null {
  const p = sessionStorage.getItem("scan_return");
  if (p) sessionStorage.removeItem("scan_return");
  return p && p.startsWith("/timbra") ? p : null;
}
