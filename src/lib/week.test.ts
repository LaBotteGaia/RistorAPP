import { describe, expect, it } from "vitest";
import { addDays, daysBetween, mondayOf } from "./week";
describe("week", () => {
  it("mercoledì 11/11/2026 → lunedì 9/11", () => expect(mondayOf(new Date(2026, 10, 11))).toBe("2026-11-09"));
  it("domenica appartiene alla settimana precedente", () => expect(mondayOf(new Date(2026, 10, 15))).toBe("2026-11-09"));
  it("addDays", () => expect(addDays("2026-11-09", 6)).toBe("2026-11-15"));
  it("daysBetween inclusivo", () => expect(daysBetween("2026-11-09", "2026-11-11")).toBe(3));
});
