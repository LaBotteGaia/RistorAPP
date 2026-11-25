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
