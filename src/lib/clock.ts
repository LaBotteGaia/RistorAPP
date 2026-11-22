export type ClockSettings = { qr_seconds: number; auto_close_hours: number; tolerance_min: number; pin_fallback: boolean };
export const DEFAULT_CLOCK: ClockSettings = { qr_seconds: 45, auto_close_hours: 12, tolerance_min: 15, pin_fallback: true };
export const clockSettings = (v: unknown): ClockSettings => ({ ...DEFAULT_CLOCK, ...((v ?? {}) as Partial<ClockSettings>) });

export type PunchResult = { action: "in" | "out" | "duplicate" | "bad_pin"; name?: string; at?: string; since?: string };

export const hm = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "—");
export const minutesBetween = (a: string, b: string) => Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
export const fmtMin = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;

/** Scostamento oltre tolleranza (minuti, positivo = in ritardo / uscita dopo). */
export function deviation(actual: string | null | undefined, planned: string | null | undefined, toleranceMin: number): number | null {
  if (!actual || !planned) return null;
  const d = Math.round((new Date(actual).getTime() - new Date(planned).getTime()) / 60000);
  return Math.abs(d) > toleranceMin ? d : null;
}

export function punchMessage(r: PunchResult): string {
  if (r.action === "in") return `Ciao ${r.name}! Entrata registrata alle ${hm(r.at)}`;
  if (r.action === "out") return `Ciao ${r.name}! Uscita registrata alle ${hm(r.at)} · ${fmtMin(minutesBetween(r.since!, r.at!))} di lavoro`;
  if (r.action === "duplicate") return `${r.name}, hai già timbrato l'entrata alle ${hm(r.at)}`;
  return "PIN non corretto";
}
