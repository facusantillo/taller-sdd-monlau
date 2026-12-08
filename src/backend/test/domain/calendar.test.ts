import { describe, expect, it } from "vitest";
import { monthOf, previousMonth } from "../../domain/calendar.js";
import { resolveStartMonth } from "../../domain/installation.js";

// Date rules with the clock fixed, at the month and year edges (G-05).

const MADRID = "Europe/Madrid";

describe("monthOf", () => {
  it("da el mes local de un instante en la zona indicada", () => {
    expect(monthOf(new Date("2026-12-08T10:00:00Z"), MADRID)).toBe("2026-12");
  });

  it("2026-11-30T23:30Z ya es diciembre en Madrid, pero sigue siendo noviembre en UTC", () => {
    const instant = new Date("2026-11-30T23:30:00Z");

    expect(monthOf(instant, MADRID)).toBe("2026-12");
    expect(monthOf(instant, "UTC")).toBe("2026-11");
  });

  it("2026-12-31T23:30Z ya es enero de 2027 en Madrid", () => {
    expect(monthOf(new Date("2026-12-31T23:30:00Z"), MADRID)).toBe("2027-01");
  });

  it("el último instante de noviembre en Madrid sigue siendo noviembre", () => {
    expect(monthOf(new Date("2026-11-30T22:59:59Z"), MADRID)).toBe("2026-11");
  });
});

describe("previousMonth", () => {
  it("da el mes anterior dentro del mismo año", () => {
    expect(previousMonth("2026-12")).toBe("2026-11");
  });

  it("enero pasa a diciembre del año anterior", () => {
    expect(previousMonth("2027-01")).toBe("2026-12");
  });
});

describe("resolveStartMonth", () => {
  const today = new Date("2026-12-08T10:00:00Z");

  it("sin mes solicitado devuelve el mes en curso de la zona", () => {
    expect(resolveStartMonth(undefined, today, MADRID)).toEqual({ ok: true, month: "2026-12" });
  });

  it("sin mes solicitado usa el mes local aunque en UTC aún sea el anterior", () => {
    expect(resolveStartMonth(undefined, new Date("2026-11-30T23:30:00Z"), MADRID)).toEqual({
      ok: true,
      month: "2026-12",
    });
  });

  it("acepta el mes en curso", () => {
    expect(resolveStartMonth("2026-12", today, MADRID)).toEqual({ ok: true, month: "2026-12" });
  });

  it("acepta el mes anterior", () => {
    expect(resolveStartMonth("2026-11", today, MADRID)).toEqual({ ok: true, month: "2026-11" });
  });

  it("en enero acepta diciembre del año anterior", () => {
    expect(resolveStartMonth("2026-12", new Date("2027-01-05T10:00:00Z"), MADRID)).toEqual({
      ok: true,
      month: "2026-12",
    });
  });

  it.each(["2026-10", "2027-01", "diciembre", "2026-13", "2026-1"])("rechaza %s e indica los meses admitidos", (month) => {
    expect(resolveStartMonth(month, today, MADRID)).toEqual({ ok: false, allowed: ["2026-12", "2026-11"] });
  });
});
