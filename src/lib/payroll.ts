/** Report paghe mensile: stessa struttura del foglio "Report" dell'Excel storico. Funzioni pure. */
export type PEntry = { employee_id: string; clock_in: string; clock_out: string | null; /** patrono del locale "MM-DD" */ patron?: string | null };
export type PAbsence = { employee_id: string; date: string; reason: "ferie" | "permesso" | "malattia" | "altro"; minutes: number };
export type PayRow = { employee_id: string; worked: number; ferie: number; permessi: number; malattia: number; assenze: number; paid: number; permessiDaPagare: number; domenica: number; festivi: number; festiviDomenica: number };

const mins = (a: string, b: string) => Math.max(0, Math.round((+new Date(b) - +new Date(a)) / 60000));

const ymdLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Festività nazionali italiane (incluso Lunedì dell'Angelo) come "YYYY-MM-DD". */
export function italianHolidays(year: number): Set<string> {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  const pasquetta = ymdLocal(new Date(year, month - 1, day + 1));
  return new Set([...["01-01", "01-06", "04-25", "05-01", "06-02", "08-15", "11-01", "12-08", "12-25", "12-26", ...(year >= 2026 ? ["10-04"] : [])].map((x) => `${year}-${x}`), pasquetta]);
}

/** Ore della timbratura attribuite al giorno di ingresso (data locale). */
/** Festivo che cade di domenica → "festdom" (maggiorazione diversa dalla domenica ordinaria). */
export const dayKind = (iso: string, patron?: string | null): "dom" | "fest" | "festdom" | null => {
  const d = new Date(iso), k = ymdLocal(d);
  const fest = italianHolidays(d.getFullYear()).has(k) || (!!patron && k.slice(5) === patron);
  if (d.getDay() === 0) return fest ? "festdom" : "dom";
  return fest ? "fest" : null;
};

export function buildPayroll(employeeIds: string[], entries: PEntry[], absences: PAbsence[]): PayRow[] {
  return employeeIds.map((id) => {
    const mine = entries.filter((e) => e.employee_id === id && e.clock_out);
    const worked = mine.reduce((s, e) => s + mins(e.clock_in, e.clock_out!), 0);
    const of = (k: string) => mine.filter((e) => dayKind(e.clock_in, e.patron) === k).reduce((s, e) => s + mins(e.clock_in, e.clock_out!), 0);
    const domenica = of("dom"), festivi = of("fest"), festiviDomenica = of("festdom");
    const ab = absences.filter((a) => a.employee_id === id);
    const sum = (r: PAbsence["reason"]) => ab.filter((a) => a.reason === r).reduce((s, a) => s + a.minutes, 0);
    const ferie = sum("ferie"), permessi = sum("permesso"), malattia = sum("malattia");
    const assenze = new Set(ab.map((a) => a.date)).size;
    return { employee_id: id, worked, ferie, permessi, malattia, assenze, paid: worked + ferie + permessi + malattia, permessiDaPagare: 0, domenica, festivi, festiviDomenica };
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

/** Minuti → "h:mm" (es. 165:30). */
export const fmtHM = (m: number) => `${Math.floor(Math.round(m) / 60)}:${String(Math.round(m) % 60).padStart(2, "0")}`;
/** "h:mm" oppure decimale ("6,5") → minuti. */
export const parseHM = (v: string) => {
  const t = v.trim();
  const hm = /^(\d+):(\d{1,2})$/.exec(t);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  return Math.round((Number(t.replace(",", ".")) || 0) * 60);
};
