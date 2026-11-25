/** Report paghe mensile: stessa struttura del foglio "Report" dell'Excel storico. Funzioni pure. */
export type PEntry = { employee_id: string; clock_in: string; clock_out: string | null };
export type PAbsence = { employee_id: string; date: string; reason: "ferie" | "permesso" | "malattia" | "altro"; minutes: number };
export type PayRow = { employee_id: string; worked: number; ferie: number; permessi: number; malattia: number; assenze: number; paid: number; permessiDaPagare: number };

const mins = (a: string, b: string) => Math.max(0, Math.round((+new Date(b) - +new Date(a)) / 60000));

export function buildPayroll(employeeIds: string[], entries: PEntry[], absences: PAbsence[]): PayRow[] {
  return employeeIds.map((id) => {
    const worked = entries.filter((e) => e.employee_id === id && e.clock_out).reduce((s, e) => s + mins(e.clock_in, e.clock_out!), 0);
    const ab = absences.filter((a) => a.employee_id === id);
    const sum = (r: PAbsence["reason"]) => ab.filter((a) => a.reason === r).reduce((s, a) => s + a.minutes, 0);
    const ferie = sum("ferie"), permessi = sum("permesso"), malattia = sum("malattia");
    const assenze = new Set(ab.map((a) => a.date)).size;
    return { employee_id: id, worked, ferie, permessi, malattia, assenze, paid: worked + ferie + permessi + malattia, permessiDaPagare: 0 };
  });
}

/** Righe giornaliere stile foglio Cucina/Sala: fino a 2 coppie entrata/uscita per giorno (data locale). */
export function dailyPairs(entries: PEntry[], days: string[], dayOf: (iso: string) => string) {
  return days.map((d) => {
    const list = entries.filter((e) => dayOf(e.clock_in) === d).sort((a, b) => +new Date(a.clock_in) - +new Date(b.clock_in));
    const total = list.filter((e) => e.clock_out).reduce((s, e) => s + mins(e.clock_in, e.clock_out!), 0);
    return { date: d, pairs: list.slice(0, 2), extra: list.length > 2, total };
  });
}

/** Ore decimali come nel foglio Excel (es. 6.5). */
export const decH = (m: number) => Math.round((m / 60) * 100) / 100;
