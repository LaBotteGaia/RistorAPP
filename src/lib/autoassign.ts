/** Assegnazione automatica delle persone ai turni liberi. Pura: nessun accesso al database. */
export type AShift = { id: string; role_id: string; employee_id: string | null; weekday: number; window_code: string | null; start: number; end: number };
export type ACand = {
  id: string;
  roles: { role_id: string; primary: boolean }[];
  prefs: { weekday: number; window_code: string; pref: "never" | "always" }[];
  weeklyLimitMin: number | null;
  busy: { start: number; end: number }[]; // ferie/permessi approvati
};

const matches = (p: ACand["prefs"][number], s: AShift) => p.weekday === s.weekday && (p.window_code === "*" || p.window_code === s.window_code);

export function autoAssign(shifts: AShift[], cands: ACand[]): Map<string, string> {
  const out = new Map<string, string>();
  const load = new Map<string, { start: number; end: number }[]>();
  const mins = new Map<string, number>();
  const book = (e: string, s: AShift) => {
    load.set(e, [...(load.get(e) ?? []), { start: s.start, end: s.end }]);
    mins.set(e, (mins.get(e) ?? 0) + (s.end - s.start) / 60000);
  };
  for (const s of shifts) if (s.employee_id) book(s.employee_id, s);
  for (const s of [...shifts].filter((x) => !x.employee_id).sort((a, b) => a.start - b.start)) {
    const dur = (s.end - s.start) / 60000;
    const ok = cands.filter((c) => {
      if (!c.roles.some((r) => r.role_id === s.role_id)) return false;
      if (c.prefs.some((p) => p.pref === "never" && matches(p, s))) return false;
      const overlap = (x: { start: number; end: number }) => x.start < s.end && s.start < x.end;
      if (c.busy.some(overlap) || (load.get(c.id) ?? []).some(overlap)) return false;
      if (c.weeklyLimitMin != null && (mins.get(c.id) ?? 0) + dur > c.weeklyLimitMin) return false;
      return true;
    });
    const score = (c: ACand) =>
      (c.prefs.some((p) => p.pref === "always" && matches(p, s)) ? 1000 : 0) +
      (c.roles.some((r) => r.role_id === s.role_id && r.primary) ? 100 : 0) -
      (mins.get(c.id) ?? 0) / 60;
    const best = ok.sort((a, b) => score(b) - score(a))[0];
    if (best) { out.set(s.id, best.id); book(best.id, s); }
  }
  return out;
}
