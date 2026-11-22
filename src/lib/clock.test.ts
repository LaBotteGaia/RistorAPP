import { describe, expect, it } from "vitest";
import { clockSettings, deviation, minutesBetween } from "./clock";

describe("marcatempo", () => {
  it("segnala lo scostamento solo oltre la tolleranza", () => {
    expect(deviation("2026-11-20T09:10:00Z", "2026-11-20T09:00:00Z", 15)).toBeNull();
    expect(deviation("2026-11-20T09:20:00Z", "2026-11-20T09:00:00Z", 15)).toBe(20);
    expect(deviation("2026-11-20T08:40:00Z", "2026-11-20T09:00:00Z", 15)).toBe(-20);
  });
  it("conta i minuti lavorati", () => {
    expect(minutesBetween("2026-11-20T09:00:00Z", "2026-11-20T15:15:00Z")).toBe(375);
  });
  it("usa i valori predefiniti del locale se mancano", () => {
    expect(clockSettings({ qr_seconds: 30 })).toEqual({ qr_seconds: 30, auto_close_hours: 12, tolerance_min: 15, pin_fallback: true });
  });
});
