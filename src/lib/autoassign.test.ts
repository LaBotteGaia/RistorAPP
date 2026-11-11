import { describe, expect, it } from "vitest";
import { autoAssign, type ACand, type AShift } from "./autoassign";

const H = 3600000;
const sh = (id: string, weekday: number, code: string, startH: number, endH: number, role = "cam"): AShift =>
  ({ id, role_id: role, employee_id: null, weekday, window_code: code, start: (weekday * 24 + startH) * H, end: (weekday * 24 + endH) * H });
const cand = (id: string, extra: Partial<ACand> = {}): ACand => ({ id, roles: [{ role_id: "cam", primary: false }], prefs: [], weeklyLimitMin: null, busy: [], ...extra });

describe("autoAssign", () => {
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
