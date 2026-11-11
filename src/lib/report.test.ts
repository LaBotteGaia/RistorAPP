import { describe, expect, it } from "vitest";
import { leaveInWeek, shiftMinutes } from "./report";

describe("report", () => {
  it("conta i minuti del turno", () => {
    expect(shiftMinutes({ starts_at: "2026-11-09T09:00:00Z", ends_at: "2026-11-09T15:30:00Z" })).toBe(390);
  });
  it("ripartisce le ferie sui giorni che cadono nella settimana", () => {
    // 10 giorni, 80h: 4 giorni nella settimana -> 32h
    expect(leaveInWeek({ start_date: "2026-11-12", end_date: "2026-11-21", debit_centihours: 8000 }, "2026-11-09", "2026-11-15")).toBe(3200);
  });
  it("ignora assenze fuori settimana", () => {
    expect(leaveInWeek({ start_date: "2026-11-20", end_date: "2026-11-21", debit_centihours: 1600 }, "2026-11-09", "2026-11-15")).toBe(0);
  });
});
