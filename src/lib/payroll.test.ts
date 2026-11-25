import { describe, expect, it } from "vitest";
import { buildPayroll, dailyPairs } from "./payroll";

describe("report paghe", () => {
  it("le ore retribuite sommano lavorate, ferie, permessi e malattia", () => {
    const [r] = buildPayroll(["a"], [{ employee_id: "a", clock_in: "2026-03-01T08:00:00Z", clock_out: "2026-03-01T14:00:00Z" }],
      [{ employee_id: "a", date: "2026-03-02", reason: "ferie", minutes: 240 }, { employee_id: "a", date: "2026-03-03", reason: "malattia", minutes: 300 }]);
    expect(r!.worked).toBe(360);
    expect(r!.paid).toBe(900);
    expect(r!.assenze).toBe(2);
  });
  it("una timbratura senza uscita non conta ore", () => {
    const [r] = buildPayroll(["a"], [{ employee_id: "a", clock_in: "2026-03-01T08:00:00Z", clock_out: null }], []);
    expect(r!.worked).toBe(0);
  });
  it("il giorno raccoglie pranzo e cena come due coppie", () => {
    const e = [{ employee_id: "a", clock_in: "2026-03-01T17:00:00Z", clock_out: "2026-03-01T22:00:00Z" }, { employee_id: "a", clock_in: "2026-03-01T09:00:00Z", clock_out: "2026-03-01T14:00:00Z" }];
    const [d] = dailyPairs(e, ["2026-03-01"], (i) => i.slice(0, 10));
    expect(d!.pairs[0]!.clock_in).toContain("T09");
    expect(d!.total).toBe(600);
  });
});

import { italianHolidays, fmtHM, parseHM, buildPayroll as bp } from "./payroll";
describe("domeniche e festivi", () => {
  it("Pasquetta 2026 è il 6 aprile", () => expect(italianHolidays(2026).has("2026-04-06")).toBe(true));
  it("San Francesco (4 ottobre) è festivo dal 2026", () => expect(italianHolidays(2026).has("2026-10-04")).toBe(true));
  it("il patrono locale conta come festivo", () => {
    const [r] = bp(["x"], [{ employee_id: "x", clock_in: new Date("2026-06-24T09:00").toISOString(), clock_out: new Date("2026-06-24T12:00").toISOString(), patron: "06-24" }], []);
    expect(r!.festivi).toBe(180);
  });
  it("separa domeniche, festivi infrasettimanali e festivi di domenica", () => {
    const e = (d: string, a: string, b: string) => ({ employee_id: "x", clock_in: new Date(`${d}T${a}`).toISOString(), clock_out: new Date(`${d}T${b}`).toISOString() });
    // dom 1/11/2026 = Ognissanti di domenica → festivo di domenica; mar 8/12 = festivo; lun 9/11 feriale
    const [r] = bp(["x"], [e("2026-11-01", "09:00", "15:00"), e("2026-12-08", "18:00", "23:30"), e("2026-11-09", "09:00", "12:00")], []);
    expect(r!.festiviDomenica).toBe(360);
    expect(r!.domenica).toBe(0);
    expect(r!.festivi).toBe(330);
    expect(r!.worked).toBe(870);
  });
  it("formato ore:minuti", () => { expect(fmtHM(870)).toBe("14:30"); expect(parseHM("14:30")).toBe(870); expect(parseHM("6,5")).toBe(390); });
});
