import { describe, expect, it } from "vitest";
import { assignPeriod, isOpen, type PeriodState } from "../../domain/periods.js";

// Assignment of the accounting period (RF-03, D-11, D-28, D-72): the month of
// the date if open, otherwise the first open month after it.

const startingIn = (startMonth: string, closed: string[] = []): PeriodState => ({
  startMonth,
  closedMonths: new Set(closed),
});

describe("isOpen", () => {
  it("un mes anterior al de inicio cuenta como cerrado", () => {
    expect(isOpen("2026-11", startingIn("2026-12"))).toBe(false);
  });

  it("el mes de inicio y los posteriores sin cierre están abiertos", () => {
    expect(isOpen("2026-12", startingIn("2026-12"))).toBe(true);
    expect(isOpen("2027-01", startingIn("2026-12"))).toBe(true);
  });

  it("un mes con cierre está cerrado", () => {
    expect(isOpen("2026-12", startingIn("2026-11", ["2026-12"]))).toBe(false);
  });
});

describe("assignPeriod", () => {
  it("una fecha anterior al mes de inicio va al mes de inicio", () => {
    expect(assignPeriod("2026-11-20", startingIn("2026-12"))).toBe("2026-12");
  });

  it("el último día del mes anterior al inicio va al mes de inicio", () => {
    expect(assignPeriod("2026-11-30", startingIn("2026-12"))).toBe("2026-12");
  });

  it("una fecha en el mes de inicio va al mes de inicio", () => {
    expect(assignPeriod("2026-12-01", startingIn("2026-12"))).toBe("2026-12");
  });

  it("una fecha posterior al mes de inicio va a su propio mes", () => {
    expect(assignPeriod("2026-12-05", startingIn("2026-11"))).toBe("2026-12");
    expect(assignPeriod("2026-11-30", startingIn("2026-11"))).toBe("2026-11");
  });

  it("salta los meses cerrados consecutivos hasta el primero abierto", () => {
    expect(assignPeriod("2026-12-05", startingIn("2026-11", ["2026-12", "2027-01"]))).toBe("2027-02");
  });

  it("desde antes del inicio también salta los meses cerrados posteriores", () => {
    expect(assignPeriod("2026-10-15", startingIn("2026-11", ["2026-11"]))).toBe("2026-12");
  });
});
