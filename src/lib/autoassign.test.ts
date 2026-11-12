import { describe, expect, it } from "vitest";
import { plannableMinutes, autoAssign, eveningOverLimit, DEFAULT_RULES, eveningCapacityNeed, type ACand, type AShift } from "./autoassign";

const H = 3600000;
const sh = (id: string, weekday: number, code: string, startH: number, endH: number, role = "cam"): AShift =>
  ({ id, role_id: role, employee_id: null, weekday, window_code: code, start: (weekday * 24 + startH) * H, end: (weekday * 24 + endH) * H });
const cand = (id: string, extra: Partial<ACand> = {}): ACand => ({ id, roles: [{ role_id: "cam", primary: false }], prefs: [], weeklyLimitMin: null, busy: [], ...extra });

describe("autoAssign", () => {
  it("rispetta i turni massimi a settimana", () => {
    const r = autoAssign([sh("s1", 0, "pranzo", 11, 15), sh("s2", 2, "pranzo", 11, 15), sh("s3", 4, "pranzo", 11, 15)], [cand("a", { maxShifts: 2 })]);
    expect([...r.values()].length).toBe(2);
  });
  it("rispetta i turni massimi per fascia se c'è un'alternativa", () => {
    const r = autoAssign([sh("c1", 0, "cena", 19, 23), sh("c2", 2, "cena", 19, 23)], [cand("a", { maxShiftsByWindow: { cena: 1 } }), cand("b")]);
    expect(new Set(r.values())).toEqual(new Set(["a", "b"]));
  });
  it("supera il massimo solo se nessun altro può coprire il turno", () => {
    const r = autoAssign([sh("c1", 0, "cena", 19, 23), sh("c2", 2, "cena", 19, 23), sh("x", 4, "pranzo", 11, 15, "altro")], [cand("a", { maxShiftsByWindow: { cena: 1 } })]);
    expect(r.get("c2")).toBe("a");
  });
  it("dà precedenza a chi è sotto il minimo di turni", () => {
    const r = autoAssign([sh("p1", 0, "pranzo", 11, 15), sh("p2", 2, "pranzo", 11, 15), sh("x", 4, "pranzo", 11, 15, "altro")], [cand("a"), cand("b", { minShifts: 2 })]);
    expect([r.get("p1"), r.get("p2")]).toEqual(["b", "b"]);
  });
  it("non assegna mai il martedì sera a chi non vuole", () => {
    const r = autoAssign([sh("s", 1, "cena", 19, 23)], [cand("a", { prefs: [{ weekday: 1, window_code: "cena", pref: "never" }] })]);
    expect(r.get("s")).toBeUndefined();
  });
  it("preferisce chi vuole esserci sempre nel fine settimana", () => {
    const r = autoAssign([sh("s", 5, "pranzo", 11, 15)], [cand("a"), cand("b", { prefs: [{ weekday: 5, window_code: "*", pref: "always" }] })]);
    expect(r.get("s")).toBe("b");
  });
  it("preferisce la mansione principale", () => {
    const r = autoAssign([sh("s", 0, "pranzo", 11, 15)], [cand("a"), cand("b", { roles: [{ role_id: "cam", primary: true }] })]);
    expect(r.get("s")).toBe("b");
  });
  it("rispetta le ore settimanali da contratto", () => {
    const r = autoAssign([sh("s1", 0, "pranzo", 11, 15), sh("s2", 1, "pranzo", 11, 15)], [cand("a", { weeklyLimitMin: 300 })]);
    expect(r.get("s1")).toBe("a");
    expect(r.get("s2")).toBeUndefined();
  });
  it("non assegna turni sovrapposti né durante le ferie", () => {
    const r = autoAssign([sh("s1", 0, "pranzo", 11, 15), sh("s2", 0, "pranzo", 12, 16), sh("s3", 2, "cena", 19, 23)],
      [cand("a", { busy: [{ start: 2 * 24 * H, end: 3 * 24 * H }] })]);
    expect(r.get("s1")).toBe("a");
    expect(r.get("s2")).toBeUndefined();
    expect(r.get("s3")).toBeUndefined();
  });
});

describe("regole di rotazione", () => {
  const free = { ...DEFAULT_RULES, minRestHours: 0, maxDaysInRow: 0 };
  it("chi chiude il venerdì sera non apre alle 9 del sabato", () => {
    const r = autoAssign([sh("vp", 4, "pranzo", 9, 15, "x"), sh("ven", 4, "cena", 17, 24), sh("sab", 5, "pranzo", 9, 15), sh("sc", 5, "cena", 19, 24, "x")], [cand("a")], free);
    expect(r.get("ven")).toBe("a");
    expect(r.get("sab")).toBeUndefined();
  });
  it("rispetta 11 ore di riposo tra due turni", () => {
    const r = autoAssign([sh("a1", 0, "cena", 17, 24), sh("a2", 1, "pranzo", 9, 15)], [cand("a")], { ...DEFAULT_RULES, noCloseOpen: false });
    expect(r.get("a2")).toBeUndefined();
  });
  it("non supera 6 giorni consecutivi", () => {
    const days = [0, 1, 2, 3, 4, 5, 6].map((d) => sh(`d${d}`, d, "pranzo", 11, 15));
    const r = autoAssign(days, [cand("a")], { ...DEFAULT_RULES, minDaysOff: 0 });
    expect(r.size).toBe(6);
  });
  it("con un solo turno al giorno non fa lo spezzato", () => {
    const r = autoAssign([sh("p", 0, "pranzo", 11, 15), sh("c", 0, "cena", 19, 23)], [cand("a")], { ...free, maxShiftsPerDay: 1, noCloseOpen: false });
    expect(r.get("c")).toBeUndefined();
  });
  it("ruota rispetto alla settimana precedente", () => {
    const prev = { ...sh("h", -7, "pranzo", 11, 15), employee_id: "a" };
    const r = autoAssign([sh("s", 0, "pranzo", 11, 15)], [cand("a"), cand("b")], DEFAULT_RULES, [prev]);
    expect(r.get("s")).toBe("b");
  });
  it("lascia almeno un giorno libero oltre alla chiusura", () => {
    const days = [1, 2, 3, 4, 5, 6].map((d) => sh(`d${d}`, d, "pranzo", 11, 15)); // lunedì chiuso
    const r = autoAssign(days, [cand("a")], { ...DEFAULT_RULES, maxDaysInRow: 0 });
    expect(r.size).toBe(5);
  });
  it("non mette la stessa persona in due turni contemporanei", () => {
    const r = autoAssign([sh("x", 0, "pranzo", 11, 15), sh("y", 0, "pranzo", 11, 15, "cam")], [cand("a")]);
    expect(r.size).toBe(1);
  });
  it("fa ruotare il weekend libero rispetto alla settimana prima", () => {
    const prev = [{ ...sh("h1", -2, "pranzo", 11, 15), employee_id: "a" }, { ...sh("h2", -1, "pranzo", 11, 15), employee_id: "a" }];
    const r = autoAssign([sh("s", 5, "pranzo", 11, 15)], [cand("a"), cand("b")], { ...DEFAULT_RULES, fairWeekends: false, rotate: false }, prev);
    expect(r.get("s")).toBe("b");
  });
  const off = { ...DEFAULT_RULES, minDaysOff: 0, maxDaysInRow: 0, rotate: false, fairWeekends: false, weekendOff: false, minRestHours: 0, noCloseOpen: false };
  const chef = (id: string, primary: boolean, extra: Partial<ACand> = {}) => cand(id, { roles: [{ role_id: "chef", primary }], ...extra });
  it("figura chiave: massimo 3 sere a settimana", () => {
    const eves = [0, 1, 2, 3, 4].map((d) => sh(`e${d}`, d, "cena", 19, 23, "chef"));
    const r = autoAssign(eves, [chef("a", true)], { ...off, keyRoles: { chef: { maxEvenings: 3 } } });
    // nessuna riserva: le sere oltre il tetto sono coperte solo come caso limite, e risultano evidenziate
    expect(r.size).toBe(5);
    const assigned = eves.map((e) => ({ ...e, employee_id: r.get(e.id) ?? null }));
    expect(eveningOverLimit(assigned, { ...off, keyRoles: { chef: { maxEvenings: 3 } } }, () => [{ role_id: "chef", primary: true }]).size).toBe(2);
  });
  it("il tetto della mansione principale vale anche sulle sere in mansione secondaria", () => {
    const rules = { ...off, keyRoles: { resp: { maxEvenings: 3 }, cam: { maxEvenings: 5 } } };
    const resp = [0, 1, 2].map((d) => sh(`r${d}`, d, "cena", 19, 23, "resp"));
    const cam = sh("c6", 6, "cena", 19, 23, "cam");
    const stefano = cand("stefano", { roles: [{ role_id: "resp", primary: true }, { role_id: "cam", primary: false }] });
    const other = cand("altro", { roles: [{ role_id: "cam", primary: true }] });
    const r = autoAssign([...resp, cam], [stefano, other], rules);
    expect(r.get("c6")).toBe("altro");
  });
  it("non usa un secondo responsabile come cameriere se il responsabile è già in turno", () => {
    const rules = { ...off, keyRoles: { resp: { maxEvenings: 3 } } };
    const carlo = cand("carlo", { roles: [{ role_id: "resp", primary: true }, { role_id: "cam", primary: false }], weeklyLimitMin: 50 * 60 });
    const stefano = cand("stefano", { roles: [{ role_id: "resp", primary: true }] });
    const cam = cand("cam1", { roles: [{ role_id: "cam", primary: true }], weeklyLimitMin: 20 * 60 });
    const r = autoAssign([sh("r", 4, "pranzo", 11, 15, "resp"), sh("c", 4, "pranzo", 11, 15, "cam")], [stefano, carlo, cam], rules);
    expect(r.get("c")).toBe("cam1");
  });
  it("il cameriere di ruolo vince anche se ha fatto lo stesso turno la settimana prima", () => {
    const prev = { ...sh("h", -3, "pranzo", 11, 15), employee_id: "cam1" };
    const r = autoAssign([sh("c", 4, "pranzo", 11, 15, "cam")],
      [cand("cam1", { roles: [{ role_id: "cam", primary: true }] }), cand("x", { roles: [{ role_id: "resp", primary: true }, { role_id: "cam", primary: false }], weeklyLimitMin: 50 * 60 })],
      { ...DEFAULT_RULES, keyRoles: { resp: { maxEvenings: 3 } } }, [prev]);
    expect(r.get("c")).toBe("cam1");
  });
  it("oltre il tetto serale subentra la riserva", () => {
    const eves = [0, 1, 2, 3].map((d) => sh(`e${d}`, d, "cena", 19, 23, "chef"));
    const r = autoAssign(eves, [chef("a", true), chef("b", false)], { ...off, keyRoles: { chef: { maxEvenings: 3 } } });
    expect([...r.values()].filter((v) => v === "a").length).toBe(3);
    expect([...r.values()].filter((v) => v === "b").length).toBe(1);
  });
  it("precedenza a chi ha più ore residue", () => {
    const r = autoAssign([sh("s", 0, "pranzo", 11, 15)], [cand("a", { weeklyLimitMin: 20 * 60 }), cand("b", { weeklyLimitMin: 40 * 60 })], off);
    expect(r.get("s")).toBe("b");
  });
  it("le mansioni chiave vengono coperte per prime", () => {
    const r = autoAssign([sh("cam", 0, "pranzo", 11, 15, "cam"), sh("k", 0, "pranzo", 11, 15, "chef")],
      [cand("a", { roles: [{ role_id: "cam", primary: true }, { role_id: "chef", primary: false }] })], { ...off, keyRoles: { chef: { maxEvenings: 3 } } });
    expect(r.get("k")).toBe("a");
  });
  it("niente spezzato per le figure chiave se attivo", () => {
    const r = autoAssign([sh("p", 0, "pranzo", 11, 15, "chef"), sh("c", 0, "cena", 19, 23, "chef")], [chef("a", true)], { ...off, keyRoles: { chef: { maxEvenings: 0 } }, noSplitKeyEvening: true });
    expect(r.size).toBe(1);
  });
  it("capienza serale: 7 sere con tetto 3 richiedono 3 persone", () => {
    expect(eveningCapacityNeed(7, 3)).toBe(3);
  });
});

describe("priorità contratti e livellamento", () => {
  const R = { ...DEFAULT_RULES, minDaysOff: 0, maxDaysInRow: 0 };
  it("un contratto a ore passa davanti a uno a chiamata", () => {
    const r = autoAssign([sh("s", 0, "pranzo", 11, 15)], [cand("ch", { flexible: true, weeklyLimitMin: 1800 }), cand("pt", { weeklyLimitMin: 1200 })], R);
    expect(r.get("s")).toBe("pt");
  });
  it("chi è a chiamata può sforare le ore indicative per non lasciare il turno scoperto", () => {
    const r = autoAssign([sh("s1", 0, "pranzo", 11, 15), sh("s2", 1, "pranzo", 11, 15)], [cand("ch", { flexible: true, weeklyLimitMin: 300 })], R);
    expect(r.get("s2")).toBe("ch");
  });
  it("un contratto a ore non sfora il proprio monte ore", () => {
    const r = autoAssign([sh("s1", 0, "pranzo", 11, 15), sh("s2", 1, "pranzo", 11, 15)], [cand("pt", { weeklyLimitMin: 300 })], R);
    expect(r.get("s2")).toBeUndefined();
  });
  it("assegna prima i turni più lunghi", () => {
    const r = autoAssign([sh("corto", 0, "pranzo", 11, 14), sh("lungo", 1, "pranzo", 10, 16)], [cand("a", { weeklyLimitMin: 360, flexible: false })], R);
    expect(r.get("lungo")).toBe("a");
    expect(r.get("corto")).toBeUndefined();
  });
  it("oltre 5 turni preferisce chi ne ha meno anche con più ore residue", () => {
    const days = [0, 1, 2, 3, 4].map((d) => sh(`p${d}`, d, "pranzo", 11, 15));
    const pre = days.map((s) => ({ ...s, employee_id: "big" }));
    const r = autoAssign([...pre, sh("x", 5, "pranzo", 11, 15)], [cand("big", { weeklyLimitMin: 2400 }), cand("small", { weeklyLimitMin: 1200 })], R);
    expect(r.get("x")).toBe("small");
  });
});

describe("turni sfavoriti", () => {
  it("preferisce chi non ha il turno sfavorito", async () => {
    const { autoAssign, DEFAULT_RULES } = await import("./autoassign");
    const sh = [{ id: "s", role_id: "r", employee_id: null, weekday: 0, window_code: "cena", start: 0, end: 3600000 }];
    const mk = (id: string, avoid: boolean) => ({ id, roles: [{ role_id: "r", primary: true }], prefs: avoid ? [{ weekday: 0, window_code: "cena", pref: "avoid" as const }] : [], weeklyLimitMin: null, busy: [] });
    expect(autoAssign(sh, [mk("a", true), mk("b", false)], DEFAULT_RULES).get("s")).toBe("b");
  });
  it("assegna comunque lo sfavorito se è l'unico disponibile", async () => {
    const { autoAssign, DEFAULT_RULES } = await import("./autoassign");
    const sh = [{ id: "s", role_id: "r", employee_id: null, weekday: 0, window_code: "cena", start: 0, end: 3600000 }];
    const c = { id: "a", roles: [{ role_id: "r", primary: true }], prefs: [{ weekday: 0, window_code: "cena", pref: "avoid" as const }], weeklyLimitMin: null, busy: [] };
    expect(autoAssign(sh, [c], DEFAULT_RULES).get("s")).toBe("a");
  });
});

describe("preferenza turni spezzati", () => {
  const mk = (id: string, start: number): AShift => ({ id, role_id: "r", employee_id: null, weekday: 0, window_code: id, start, end: start + 3 * 3600000 });
  const shifts = [mk("pranzo", 12 * 3600000), mk("cena", 19 * 3600000)];
  const c = (id: string, splitPref: "neutral" | "single" | "split"): ACand => ({ id, roles: [{ role_id: "r", primary: true }], prefs: [], weeklyLimitMin: null, busy: [], splitPref });
  const rules = { ...DEFAULT_RULES, minDaysOff: 0, minRestHours: 0, noCloseOpen: false };
  it("chi preferisce lo spezzato fa pranzo e cena", () => {
    const out = autoAssign(shifts, [c("a", "split"), c("b", "neutral")], rules);
    expect(out.get("pranzo")).toBe(out.get("cena"));
  });
  it("chi preferisce i singoli non fa lo spezzato se c'è altri", () => {
    const out = autoAssign(shifts, [c("a", "single"), c("b", "single")], rules);
    expect(out.get("pranzo")).not.toBe(out.get("cena"));
  });
});

describe("equità tra stesso monte ore", () => {
  it("stesso numero di turni a chi ha le stesse ore", () => {
    const shifts = [0, 1, 2, 3].map((d) => sh(`p${d}`, d, "pranzo", 11, 15));
    const r = autoAssign(shifts, [cand("a", { weeklyLimitMin: 1800 }), cand("b", { weeklyLimitMin: 1800 })], { ...DEFAULT_RULES, minDaysOff: 0 });
    const n = (id: string) => [...r.values()].filter((x) => x === id).length;
    expect([n("a"), n("b")]).toEqual([2, 2]);
  });
  it("sabato e domenica a persone diverse con le stesse ore", () => {
    const r = autoAssign([sh("sab", 5, "cena", 19, 23), sh("dom", 6, "cena", 19, 23)], [cand("a", { weeklyLimitMin: 1800 }), cand("b", { weeklyLimitMin: 1800 })]);
    expect(r.get("sab")).not.toBe(r.get("dom"));
  });
});

describe("livelli di mansione e sere proporzionate", () => {
  const off = { ...DEFAULT_RULES, noCloseOpen: false, minRestHours: 0, maxDaysInRow: 0, minDaysOff: 0, weekendOff: false, rotate: false, fairWeekends: false, balanceRemaining: false };
  const s1 = (id: string, wd: number, w: string, a: number, b: number): AShift => ({ id, role_id: "lav", employee_id: null, weekday: wd, window_code: w, start: Date.UTC(2026, 0, 5 + wd, a), end: Date.UTC(2026, 0, 5 + wd, b) });
  it("estrema necessità solo se nessun altro è disponibile", () => {
    const em = { id: "cam", roles: [{ role_id: "lav", primary: false, level: 3 as const }], prefs: [], weeklyLimitMin: null, busy: [] };
    const sup = { id: "sup", roles: [{ role_id: "lav", primary: false, level: 2 as const }], prefs: [], weeklyLimitMin: null, busy: [] };
    expect(autoAssign([s1("x", 0, "pranzo", 11, 15)], [em, sup], off).get("x")).toBe("sup");
    expect(autoAssign([s1("x", 0, "pranzo", 11, 15)], [em], off).get("x")).toBe("cam");
  });
  it("chi ha 50 ore fa più sere di chi ne ha 30", () => {
    const sh = [0, 1, 2, 3, 4, 5, 6, 7].map((d) => ({ ...s1(`c${d}`, d % 7, "cena", 19, 23), role_id: "resp", start: Date.UTC(2026, 0, 5 + d, 19), end: Date.UTC(2026, 0, 5 + d, 23) }));
    const mk = (id: string, h: number) => ({ id, roles: [{ role_id: "resp", primary: true }], prefs: [], weeklyLimitMin: h * 60, busy: [] });
    const r = autoAssign(sh, [mk("a", 50), mk("b", 30), mk("c", 30)], { ...off, maxShiftsPerDay: 2 });
    const n = (id: string) => [...r.values()].filter((v) => v === id).length;
    expect(n("a")).toBeGreaterThan(n("b"));
    expect(n("b")).toBeGreaterThanOrEqual(2);
  });
});

describe("margine ore libere", () => {
  it("toglie il margine del locale dai contratti fissi", () => {
    expect(plannableMinutes(2400, false, null, { ...DEFAULT_RULES, marginHours: 3 })).toBe(2220);
  });
  it("il margine personale prevale su quello del locale", () => {
    expect(plannableMinutes(2400, false, 0, { ...DEFAULT_RULES, marginHours: 3 })).toBe(2400);
  });
  it("nessun margine per chiamata e collaboratori", () => {
    expect(plannableMinutes(1200, true, null, { ...DEFAULT_RULES, marginHours: 3 })).toBe(1200);
  });
});

describe("bilanciamento per % di contratto e giorni di spezzato", () => {
  const R = { ...DEFAULT_RULES, minRestHours: 0, noCloseOpen: false, minDaysOff: 0, maxDaysInRow: 0, weekendOff: false, fairWeekends: false, rotate: false };
  it("chi è più indietro in % di contratto prende il turno, anche oltre il 5° turno", () => {
    const pre = [0, 1, 2, 3, 4].map((d) => ({ ...sh(`a${d}`, d, "pranzo", 11, 16), employee_id: "a" }));
    const r = autoAssign([...pre, sh("x", 5, "pranzo", 11, 16)], [cand("a", { weeklyLimitMin: 40 * 60 }), cand("b", { weeklyLimitMin: 40 * 60, flexible: true })], R);
    expect(r.get("x")).toBe("a");
  });
  it("con 0 giorni di spezzato desiderati non fa pranzo e cena lo stesso giorno", () => {
    const shifts = [sh("p0", 0, "pranzo", 11, 15), sh("c0", 0, "cena", 19, 23), sh("p1", 1, "pranzo", 11, 15), sh("c1", 1, "cena", 19, 23)];
    const r = autoAssign(shifts, [cand("a", { splitDaysTarget: 0, weeklyLimitMin: 2400 }), cand("b", { splitDaysTarget: 0, weeklyLimitMin: 2400 })], R);
    expect(r.get("p0")).not.toBe(r.get("c0"));
    expect(r.get("p1")).not.toBe(r.get("c1"));
  });
  it("chi vuole 2 giorni di spezzato li ottiene", () => {
    const shifts = [0, 1].flatMap((d) => [sh(`p${d}`, d, "pranzo", 11, 15), sh(`c${d}`, d, "cena", 19, 23)]);
    const r = autoAssign(shifts, [cand("a", { splitDaysTarget: 2, weeklyLimitMin: 2400 }), cand("b", { splitDaysTarget: 0, weeklyLimitMin: 2400 })], R);
    expect(r.get("p0")).toBe(r.get("c0"));
    expect(r.get("p1")).toBe(r.get("c1"));
  });
});

describe("priorità ai contratti fissi", () => {
  it("un fisso con ore residue batte un chiamata anche se il chiamata ha preferenza e mansione principale", () => {
    const base = Date.UTC(2026, 10, 30, 8);
    const shifts = [{ id: "s1", role_id: "r", employee_id: null, dept: "d", weekday: 1, window_code: "pranzo", start: base, end: base + 5 * 3600000 }];
    const cands = [
      { id: "chiamata", weeklyLimitMin: 1800, flexible: true, roles: [{ role_id: "r", primary: true, level: 1 as const }], prefs: [{ weekday: 1, window_code: "*", pref: "always" as const }], busy: [] },
      { id: "fisso", weeklyLimitMin: 2400, flexible: false, roles: [{ role_id: "r", primary: false, level: 2 as const }], prefs: [], busy: [] },
    ];
    expect(autoAssign(shifts, cands).get("s1")).toBe("fisso");
  });
});

import { FLEXIBLE_KINDS as FK } from "./autoassign";
import { test as t2, expect as e2 } from "vitest";
t2("tirocinanti e stagisti hanno ore depositate come i contratti fissi", () => {
  e2(FK.has("tirocinante")).toBe(false);
  e2(FK.has("stagista")).toBe(false);
  e2(FK.has("chiamata")).toBe(true);
});
describe("riposo flessibile", () => {
  it("chi chiude alle 23 può aprire alle 9 del giorno dopo se il riposo basta (9h)", () => {
    const rules = { ...DEFAULT_RULES, minRestHours: 9, minDaysOff: 0 };
    const r = autoAssign([sh("c", 0, "cena", 17, 23), sh("o", 1, "pranzo", 9, 15), sh("l", 1, "pranzo", 11, 15, "altro")], [cand("a")], rules);
    expect([r.get("c"), r.get("o")]).toEqual(["a", "a"]);
  });
  it("tollera 30 minuti di riposo in meno, non di più", () => {
    const rules = { ...DEFAULT_RULES, minRestHours: 10, minDaysOff: 0, noCloseOpen: false };
    const ok = autoAssign([sh("c", 0, "cena", 17, 23.5), sh("o", 1, "pranzo", 9, 15)], [cand("a")], rules);
    expect(ok.get("o")).toBe("a");
    const no = autoAssign([sh("c", 0, "cena", 17, 23.5), sh("o", 1, "pranzo", 8.5, 15)], [cand("a")], rules);
    expect(no.get("o")).toBeUndefined();
  });
});

describe("alternanza", () => {
  const R = { ...DEFAULT_RULES, minRestHours: 0, noCloseOpen: false, minDaysOff: 0, maxDaysInRow: 0, weekendOff: false, fairWeekends: false, rotate: false };
  it("due pari ruolo si alternano invece di fare blocchi", () => {
    const shifts = [0, 1, 2, 3].map((d) => sh(`p${d}`, d, "pranzo", 11, 15));
    const r = autoAssign(shifts, [cand("a", { weeklyLimitMin: 2400 }), cand("b", { weeklyLimitMin: 2400 })], R);
    expect(r.get("p0")).not.toBe(r.get("p1"));
    expect(r.get("p1")).not.toBe(r.get("p2"));
  });
});
