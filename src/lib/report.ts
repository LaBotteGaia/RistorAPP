/** Ore di un turno in minuti. */
export const shiftMinutes = (s: { starts_at: string; ends_at: string }) => Math.round((+new Date(s.ends_at) - +new Date(s.starts_at)) / 60000);

/** Quota (in centesimi d'ora) di una richiesta di assenza che cade nella settimana [week, week+6]. */
export function leaveInWeek(l: { start_date: string; end_date: string; debit_centihours: number }, week: string, weekEnd: string): number {
  const day = 86400000;
  const s = Math.max(+new Date(l.start_date), +new Date(week));
  const e = Math.min(+new Date(l.end_date), +new Date(weekEnd));
  if (e < s) return 0;
  const total = (+new Date(l.end_date) - +new Date(l.start_date)) / day + 1;
  const inside = (e - s) / day + 1;
  return Math.round((l.debit_centihours * inside) / total);
}

export const fmtH = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
