/** Assegnazione automatica delle persone ai turni liberi. Pura: nessun accesso al database. */
export type AShift = { id: string; role_id: string; employee_id: string | null; weekday: number; window_code: string | null; start: number; end: number; dept?: string | undefined };
export type ACand = {
  id: string;
  roles: { role_id: string; primary: boolean; level?: 1 | 2 | 3 }[]; // level: 1 principale, 2 supporto, 3 estrema necessità
  prefs: { weekday: number; window_code: string; pref: "never" | "always" | "avoid" }[];
  weeklyLimitMin: number | null;
  maxShifts?: number | null; // turni massimi a settimana (superabili solo in estrema ratio)
  minShifts?: number | null; // turni minimi a settimana (precedenza finché non raggiunti)
  maxShiftsByWindow?: Record<string, number>; // per fascia (codice)
  busy: { start: number; end: number }[]; // ferie/permessi approvati
  splitPref?: "neutral" | "single" | "split"; // preferisce turni singoli o spezzati (pranzo + cena)
  splitDaysTarget?: number | null; // giorni con turno spezzato desiderati a settimana (null = automatico)
  flexible?: boolean; // a chiamata/collaboratori: ore solo indicative, riempiono i buchi per ultimi
};
/** Inquadramenti con ore indicative: subentrano dopo i contratti a ore e possono sforare. */
export const FLEXIBLE_KINDS = new Set(["chiamata", "collaborazione_coordinata", "collaboratore_familiare"]);
/** Soglia oltre la quale ogni turno in più pesa sempre di più (livellamento verso il basso). */
export const LEVEL_SHIFTS = 5;
/** Tolleranza sul riposo minimo: le uscite reali variano di qualche minuto rispetto all'orario stabilito. */
export const REST_TOLERANCE = 30 * 60000;

/** Regole standard di rotazione, impostate per locale nella struttura operativa. */
export type ScheduleRules = {
  noCloseOpen: boolean;   // chi chiude un giorno non apre il successivo
  minRestHours: number;   // riposo minimo tra due turni (0 = nessun controllo)
  maxDaysInRow: number;   // giorni lavorati consecutivi massimi (0 = nessun limite)
  maxShiftsPerDay: number; // 1 = niente turno spezzato
  fairWeekends: boolean;  // distribuisce venerdì sera, sabato e domenica
  rotate: boolean;        // evita di ripetere lo stesso giorno e fascia della settimana prima
  minDaysOff: number;     // giorni interi liberi a settimana oltre alla chiusura (0 = nessun controllo)
  weekendOff: boolean;    // preferisce che il giorno libero cada nel fine settimana, a rotazione
  keyRoles: Record<string, { maxEvenings: number }>; // mansioni chiave (role_id): coperte per prime; maxEvenings 0 = nessun limite
  balanceRemaining: boolean; // precedenza a chi ha più ore contrattuali ancora da svolgere nella settimana
  noSplitKeyEvening: boolean; // le figure chiave che fanno la sera non fanno anche il pranzo
  marginHours: number;    // ore lasciate libere sui contratti a ore fisse per le uscite variabili
};
export const DEFAULT_RULES: ScheduleRules = { noCloseOpen: true, minRestHours: 11, maxDaysInRow: 6, maxShiftsPerDay: 2, fairWeekends: true, rotate: true, minDaysOff: 1, weekendOff: true, keyRoles: {}, balanceRemaining: true, noSplitKeyEvening: false, marginHours: 2 };
/** Ore pianificabili: contratto meno margine (personale se impostato, altrimenti del locale). I contratti flessibili non hanno margine. */
export const plannableMinutes = (contractMin: number | null, flexible: boolean, personalMarginMin: number | null | undefined, rules: ScheduleRules): number | null => {
  if (contractMin == null || flexible) return contractMin;
  const m = personalMarginMin ?? Math.round((rules.marginHours ?? 0) * 60);
  return Math.max(0, contractMin - m);
};
export const EVENING = new Set(["cena", "dopocena"]);
export const withDefaults = (r: unknown): ScheduleRules => {
  const o = { ...DEFAULT_RULES, ...((r && typeof r === "object") ? r as Partial<ScheduleRules> : {}) };
  return { ...o, keyRoles: o.keyRoles ?? {} };
};

/**
 * Tetto serale di una persona: quello della sua mansione principale se è figura chiave,
 * altrimenti quello della mansione chiave del turno. Vale su tutte le sere della settimana, qualunque mansione.
 */
export const eveningCap = (rules: ScheduleRules, roles: { role_id: string; primary: boolean }[], slotRole?: string): number => {
  if (!rules) return 0;
  const prim = roles.find((r) => r.primary);
  const pc = prim ? rules.keyRoles?.[prim.role_id]?.maxEvenings ?? 0 : 0;
  if (pc > 0) return pc;
  return slotRole ? rules.keyRoles?.[slotRole]?.maxEvenings ?? 0 : 0;
};

/** Turni serali oltre il tetto della persona (id turno), in ordine cronologico. Per evidenziare tabella e report. */
export function eveningOverLimit(shifts: { id: string; employee_id: string | null; role_id: string; window_code: string | null; start: number }[],
  rules: ScheduleRules, rolesOf: (employeeId: string) => { role_id: string; primary: boolean }[]): Set<string> {
  const out = new Set<string>();
  if (!rules) return out;
  const by = new Map<string, typeof shifts>();
  for (const s of shifts) if (s.employee_id && s.window_code && EVENING.has(s.window_code)) by.set(s.employee_id, [...(by.get(s.employee_id) ?? []), s]);
  for (const [e, list] of by) {
    const roles = rolesOf(e);
    const prim = roles.find((r) => r.primary);
    const pc = prim ? rules.keyRoles?.[prim.role_id]?.maxEvenings ?? 0 : 0;
    const sorted = [...list].sort((a, b) => a.start - b.start);
    if (pc > 0) sorted.slice(pc).forEach((x) => out.add(x.id));
    else for (const [rid, kr] of Object.entries(rules.keyRoles ?? {})) {
      if (kr.maxEvenings > 0) sorted.filter((x) => x.role_id === rid).slice(kr.maxEvenings).forEach((x) => out.add(x.id));
    }
  }
  return out;
}

/** Persone minime per coprire le sere aperte con il tetto serale indicato. */
export const eveningCapacityNeed = (openEvenings: number, maxEvenings: number) => (maxEvenings > 0 ? Math.ceil(openEvenings / maxEvenings) : openEvenings > 0 ? 1 : 0);

const matches = (p: ACand["prefs"][number], s: AShift) => p.weekday === s.weekday && (p.window_code === "*" || p.window_code === s.window_code);
const isWeekend = (s: AShift) => s.weekday === 5 || s.weekday === 6 || (s.weekday === 4 && (s.window_code === "cena" || s.window_code === "aperitivo"));
const H = 3600000;

/**
 * weekday: 0 = lunedì della settimana da pianificare; la storia (settimana precedente) usa -7..-1.
 * history: turni già assegnati della settimana prima, per riposo, giorni consecutivi e rotazione.
 */
export function autoAssign(shifts: AShift[], cands: ACand[], rules: ScheduleRules = DEFAULT_RULES, history: AShift[] = []): Map<string, string> {
  const out = new Map<string, string>();
  const all = [...history, ...shifts];
  const dayKey = (s: AShift) => `${s.dept ?? ""}|${s.weekday}`;
  const first = new Map<string, number>(), last = new Map<string, number>();
  for (const s of all) {
    const k = dayKey(s);
    first.set(k, Math.min(first.get(k) ?? Infinity, s.start));
    last.set(k, Math.max(last.get(k) ?? -Infinity, s.end));
  }
  // Contano solo i giorni con più ingressi: con un unico turno non c'è "apertura" distinta.
  const isOpening = (s: AShift) => first.get(dayKey(s)) === s.start && all.some((x) => dayKey(x) === dayKey(s) && x.start > s.start);
  const isClosing = (s: AShift) => last.get(dayKey(s)) === s.end && all.some((x) => dayKey(x) === dayKey(s) && x.end < s.end);

  const load = new Map<string, AShift[]>();
  const mins = new Map<string, number>();
  const wkend = new Map<string, number>();
  const avoided = new Map<string, number>(); // turni sfavoriti già ricevuti: il sacrificio ruota tra tutti
  const book = (e: string, s: AShift, counts: boolean) => {
    load.set(e, [...(load.get(e) ?? []), s]);
    if (!counts) return;
    mins.set(e, (mins.get(e) ?? 0) + (s.end - s.start) / 60000);
    const c0 = cands.find((c) => c.id === e);
    if (c0?.prefs.some((p) => p.pref === "avoid" && matches(p, s))) avoided.set(e, (avoided.get(e) ?? 0) + 1);
    if (isWeekend(s)) wkend.set(e, (wkend.get(e) ?? 0) + 1);
  };
  for (const s of history) if (s.employee_id) book(s.employee_id, s, false);
  for (const s of shifts) if (s.employee_id) book(s.employee_id, s, true);
  const lastWeek = (e: string, s: AShift) => history.some((h) => h.employee_id === e && h.weekday === s.weekday - 7 && h.window_code === s.window_code);

  // Giorni aperti della settimana: chi lavora in tutti non ha un giorno libero oltre alla chiusura.
  const openDays = new Set(shifts.filter((x) => x.weekday >= 0 && x.weekday <= 6).map((x) => x.weekday));
  const weekDays = (mine: AShift[]) => new Set(mine.filter((x) => x.weekday >= 0 && x.weekday <= 6).map((x) => x.weekday));
  const weWorkedLast = (e: string) => history.filter((h) => h.employee_id === e && (h.weekday === -2 || h.weekday === -1)).length;
  const daysInRow = (mine: AShift[], wd: number) => {
    const days = new Set(mine.map((x) => x.weekday)); days.add(wd);
    let run = 1;
    for (let d = wd - 1; days.has(d); d--) run++;
    for (let d = wd + 1; days.has(d); d++) run++;
    return run;
  };

    const isKey = (s: AShift) => !!rules.keyRoles?.[s.role_id];
  const isEve = (s: AShift) => !!s.window_code && EVENING.has(s.window_code);
  const keyPrim = (c: ACand) => { const p = c.roles.find((r) => r.primary); return p && rules.keyRoles?.[p.role_id] ? p.role_id : null; };
  let cur: AShift;
  const keyPrimOnSecondary = (c: ACand) => { const k = keyPrim(c); return !!k && k !== cur.role_id; };
  const keyCovered = (role: string, s: AShift) => shifts.some((x) => x.id !== s.id && x.role_id === role && x.weekday === s.weekday &&
    x.window_code === s.window_code && (x.employee_id || out.has(x.id)));
  // Fase 1: mansioni chiave; fase 2: tutte le altre.
  // Fase 1: mansioni chiave; poi turni più lunghi prima, a parità in ordine cronologico.
  const lvl = (c: ACand, role: string) => { const x = c.roles.find((r) => r.role_id === role); return !x ? 0 : x.primary ? 1 : x.level ?? 2; };
  const eves = (c: ACand) => (load.get(c.id) ?? []).filter((x) => x.weekday >= 0 && x.weekday <= 6 && isEve(x)).length;
  // Variazione deterministica: a parità di punteggio la scelta ruota tra turni e persone diverse.
  const jitter = (a: string, b: string) => { let h = 2166136261; for (const ch of a + b) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 50; };
  // Ordine: prima le sere delle figure chiave (chi chiude entra più tardi il giorno dopo), poi le altre figure chiave, poi i turni più lunghi.
  for (const s of [...shifts].filter((x) => !x.employee_id).sort((a, b) => Number(isKey(b)) - Number(isKey(a)) || Number(isKey(b) && isEve(b)) - Number(isKey(a) && isEve(a)) || (b.end - b.start) - (a.end - a.start) || a.start - b.start)) {
    cur = s;
    const dur = (s.end - s.start) / 60000;
    const closedYesterday = (c: ACand) => (load.get(c.id) ?? []).some((x) => x.weekday === s.weekday - 1 && isEve(x));
    const pick = (strict: boolean, emergency: boolean) => cands.filter((c) => {
      const lv = lvl(c, s.role_id);
      if (!lv || (lv === 3 && !emergency)) return false;
      if (c.prefs.some((p) => p.pref === "never" && matches(p, s))) return false;
      const mine = load.get(c.id) ?? [];
      const overlap = (x: { start: number; end: number }) => x.start < s.end && s.start < x.end;
      if (c.busy.some(overlap) || mine.some(overlap)) return false;
      if (c.weeklyLimitMin != null && (strict || !c.flexible) && (mins.get(c.id) ?? 0) + dur > c.weeklyLimitMin) return false;
      const thisWeek = mine.filter((x) => x.weekday >= 0 && x.weekday <= 6);
      if (strict && c.maxShifts != null && thisWeek.length >= c.maxShifts) return false;
      const wl = s.window_code ? c.maxShiftsByWindow?.[s.window_code] : undefined;
      if (strict && wl != null && thisWeek.filter((x) => x.window_code === s.window_code).length >= wl) return false;
      const sameDay = mine.filter((x) => x.weekday === s.weekday);
      if (strict && isEve(s)) {
        const cap = eveningCap(rules, c.roles, s.role_id);
        const prim = c.roles.find((r) => r.primary);
        const primCap = prim ? rules.keyRoles?.[prim.role_id]?.maxEvenings ?? 0 : 0;
        // tetto della mansione principale: conta tutte le sere; altrimenti solo le sere nella mansione chiave del turno
        const counted = primCap > 0 ? thisWeek.filter(isEve) : thisWeek.filter((x) => isEve(x) && x.role_id === s.role_id);
        if (cap > 0 && counted.length >= cap) return false;
      }
      // Anti-spreco: una figura chiave non fa una mansione secondaria se il suo ruolo chiave è già presidiato in quel servizio.
      // ...salvo dipendenti a ore fisse ancora lontani dal monte ore: meglio loro su un ruolo secondario che un collaboratore.
      const farFromTarget = !c.flexible && !!c.weeklyLimitMin && (mins.get(c.id) ?? 0) < c.weeklyLimitMin * 0.85;
      if (strict && keyPrimOnSecondary(c) && keyCovered(keyPrim(c)!, s) && !closedYesterday(c) && !farFromTarget) return false;
      if (isKey(s)) {
        if (rules.noSplitKeyEvening && sameDay.some((x) => isKey(x) && isEve(x) !== isEve(s))) return false;
      }
      if (rules.maxShiftsPerDay > 0 && sameDay.length >= rules.maxShiftsPerDay) return false;
      if (rules.minRestHours > 0 && mine.some((x) => x.weekday !== s.weekday &&
        ((x.end <= s.start && s.start - x.end < rules.minRestHours * H - REST_TOLERANCE) || (s.end <= x.start && x.start - s.end < rules.minRestHours * H - REST_TOLERANCE)))) return false;
      // Chiusura → apertura: veto solo se il riposo reale è insufficiente; altrimenti è solo sconsigliato (vedi punteggio).
      if (rules.noCloseOpen && mine.some((x) => (x.weekday === s.weekday - 1 && isClosing(x) && isOpening(s) && s.start - x.end < rules.minRestHours * H - REST_TOLERANCE) || (x.weekday === s.weekday + 1 && isClosing(s) && isOpening(x) && x.start - s.end < rules.minRestHours * H - REST_TOLERANCE))) return false;
      if (rules.maxDaysInRow > 0 && !sameDay.length && daysInRow(mine, s.weekday) > rules.maxDaysInRow) return false;
      if (rules.minDaysOff > 0 && !sameDay.length) {
        const wd = weekDays(mine); wd.add(s.weekday);
        if (openDays.size - wd.size < Math.min(rules.minDaysOff, Math.max(0, openDays.size - 1))) return false;
      }
      return true;
    });
    // Oltre il tetto serale solo in caso limite: se nessuno è disponibile entro il tetto.
    // Mansioni di estrema necessità solo se nessun altro può coprire il turno.
    // Le ore da contratto dei dipendenti hanno sempre la precedenza: chiamate e collaboratori solo se nessun fisso può coprire.
    const fixedFirst = (l: ACand[]) => (l.some((c) => !c.flexible) ? l.filter((c) => !c.flexible) : l);
    let ok = fixedFirst(pick(true, false));
    if (!ok.length) ok = fixedFirst(pick(false, false));
    if (!ok.length) ok = fixedFirst(pick(true, true));
    if (!ok.length) ok = fixedFirst(pick(false, true));
    const weOff = (c: ACand) => {
      if (!rules.weekendOff || (s.weekday !== 5 && s.weekday !== 6)) return 0;
      const other = s.weekday === 5 ? 6 : 5;
      // se lavora già l'altro giorno del weekend, toglierebbe il weekend libero; peso maggiore se lo ha lavorato anche la settimana prima
      return (load.get(c.id) ?? []).some((x) => x.weekday === other) ? 25 + weWorkedLast(c.id) * 10 : weWorkedLast(c.id) * 10;
    };
    const below = (c: ACand) => c.minShifts != null && (load.get(c.id) ?? []).filter((x) => x.weekday >= 0 && x.weekday <= 6).length < c.minShifts;
    const nWeek = (c: ACand) => (load.get(c.id) ?? []).filter((x) => x.weekday >= 0 && x.weekday <= 6).length;
    // Livellamento a numero di turni solo per i contratti flessibili; quelli a ore si bilanciano per % di contratto svolta.
    const over = (c: ACand) => (c.flexible || c.weeklyLimitMin == null ? Math.max(0, nWeek(c) + 1 - LEVEL_SHIFTS) : 0);
    const pctGap = (c: ACand) => (c.flexible || !c.weeklyLimitMin ? 0 : Math.max(0, 1 - (mins.get(c.id) ?? 0) / c.weeklyLimitMin));
    const splitScore = (c: ACand) => {
      const same = (load.get(c.id) ?? []).filter((x) => x.weekday === s.weekday);
      if (!same.length) return 0;
      if (c.splitDaysTarget != null) {
        const mine = (load.get(c.id) ?? []).filter((x) => x.weekday >= 0 && x.weekday <= 6);
        const byDay = new Map<number, number>(); for (const x of mine) byDay.set(x.weekday, (byDay.get(x.weekday) ?? 0) + 1);
        const splits = [...byDay.values()].filter((n) => n >= 2).length;
        return splits < c.splitDaysTarget ? 450 : -450;
      }
      if (!c.splitPref || c.splitPref === "neutral") return 0;
      return c.splitPref === "split" ? 250 : -250;
    };
    // Chi vuole ancora giornate piene è attratto da un giorno in cui resta aperto anche l'altro servizio.
    const splitPull = (c: ACand) => {
      if (c.splitDaysTarget == null || c.splitDaysTarget === 0) return 0;
      const mine = (load.get(c.id) ?? []).filter((x) => x.weekday >= 0 && x.weekday <= 6);
      if (mine.some((x) => x.weekday === s.weekday)) return 0;
      const byDay = new Map<number, number>(); for (const x of mine) byDay.set(x.weekday, (byDay.get(x.weekday) ?? 0) + 1);
      if ([...byDay.values()].filter((n) => n >= 2).length >= c.splitDaysTarget) return 0;
      if (!shifts.some((x) => x.id !== s.id && x.weekday === s.weekday && x.window_code !== s.window_code && !x.employee_id && !out.has(x.id) && lvl(c, x.role_id))) return 0;
      // giornate piene distanziate: niente attrazione accanto a un altro giorno di spezzato
      return (byDay.get(s.weekday - 1) ?? 0) >= 2 || (byDay.get(s.weekday + 1) ?? 0) >= 2 ? 200 : 320;
    };
    // Alternanza tra pari mansione principale: chi ha lavorato ieri cede il passo a un collega che era a riposo.
    const workedOn = (c: ACand, d: number) => (load.get(c.id) ?? []).some((x) => x.weekday === d);
    const primOf = (c: ACand) => c.roles.find((r) => r.primary)?.role_id;
    const alternate = (c: ACand) => {
      if (s.weekday <= 0 || splitPull(c) > 0 || workedOn(c, s.weekday) || !workedOn(c, s.weekday - 1)) return 0;
      const rival = ok.some((p) => p.id !== c.id && primOf(p) === primOf(c) && p.flexible === c.flexible && !workedOn(p, s.weekday - 1) && !workedOn(p, s.weekday));
      return rival ? 120 : 0;
    };
    // Weekend ripartito: chi ha già lavorato ven/sab nel segmento è sfavorito sui giorni successivi del weekend.
    const wkLoad = (c: ACand) => s.weekday < 5 ? 0 : new Set(inDeptAll(c).filter((x) => x.weekday >= 4 && x.weekday < s.weekday).map((x) => x.weekday)).size * 60;
    const inDeptAll = (c: ACand) => (load.get(c.id) ?? []).filter((x) => x.weekday >= 0 && x.weekday <= 6 && (s.dept == null || x.dept === s.dept));
    // Equità nel segmento: chi ha lo stesso monte ore fa lo stesso numero di turni, festivi (dom) e prefestivi (sab, ven sera) ripartiti.
    const inDept = (c: ACand) => (load.get(c.id) ?? []).filter((x) => x.weekday >= 0 && x.weekday <= 6 && (s.dept == null || x.dept === s.dept));
    const kindOf = (x: AShift) => (x.weekday === 6 ? "fest" : isWeekend(x) ? "pref" : "fer");
    const peers = (c: ACand) => ok.filter((p) => !p.flexible && !c.flexible && p.weeklyLimitMin === c.weeklyLimitMin);
    const fair = (c: ACand) => {
      const pr = peers(c); if (pr.length < 2) return 0;
      const k = kindOf(s);
      const n = (p: ACand) => new Set(inDept(p).map((x) => x.weekday)).size + (p.splitDaysTarget == null ? inDept(p).length / 2 : 0), nk = (p: ACand) => inDept(p).filter((x) => kindOf(x) === k).length;
      const minN = Math.min(...pr.map(n)), minK = Math.min(...pr.map(nk));
      return (n(c) - minN) * 90 + (k !== "fer" ? (nk(c) - minK) * 70 : 0);
    };
    const score = (c: ACand) => splitScore(c) - fair(c) + pctGap(c) * (lvl(c, s.role_id) === 1 ? 700 : 250) + splitPull(c) - alternate(c) - wkLoad(c) +
      // contratti a ore prima, a chiamata/collaboratori come riempitivi (ma la mansione chiave principale resta prioritaria)
      (c.flexible ? -350 : 0) -
      // livellamento: penalità crescente oltre la soglia, e lieve preferenza per chi ha meno presenze
      over(c) * over(c) * 120 - nWeek(c) * 8 +
      (below(c) ? 500 : 0) +
      (c.prefs.some((p) => p.pref === "always" && matches(p, s)) ? 1000 : 0) -
      (c.prefs.some((p) => p.pref === "avoid" && matches(p, s)) ? 150 + (avoided.get(c.id) ?? 0) * 120 : 0) +
      // la mansione principale prevale su rotazione e monte ore; le figure chiave restano libere per il loro ruolo
      (c.roles.some((r) => r.role_id === s.role_id && r.primary) ? 400 : 0) -
      (keyPrimOnSecondary(c) && !closedYesterday(c) ? 200 : 0) -
      (lvl(c, s.role_id) === 3 ? 600 : 0) -
      // sere ripartite tra pari ruolo in proporzione alle ore da contratto (chi ha più ore ne fa di più)
      (isEve(s) ? (eves(c) + 1) * 4500 / Math.max(10, (c.weeklyLimitMin ?? 2400) / 60) : 0) +
      jitter(s.id, c.id) -
      (rules.noCloseOpen && (load.get(c.id) ?? []).some((x) => (x.weekday === s.weekday - 1 && isClosing(x) && isOpening(s)) || (x.weekday === s.weekday + 1 && isClosing(s) && isOpening(x))) ? 250 : 0) -
      (rules.rotate && lastWeek(c.id, s) ? 30 : 0) -
      (rules.fairWeekends && isWeekend(s) ? (wkend.get(c.id) ?? 0) * 20 : 0) -
      weOff(c) +
      (rules.balanceRemaining && c.weeklyLimitMin != null && !c.flexible ? (c.weeklyLimitMin - (mins.get(c.id) ?? 0)) / 60 * 3 : -(mins.get(c.id) ?? 0) / 60);
    const best = ok.sort((a, b) => score(b) - score(a))[0];
    if (best) { out.set(s.id, best.id); book(best.id, s, true); }
  }
  return out;
}
