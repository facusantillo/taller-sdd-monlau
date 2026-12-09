import { afterEach, describe, expect, it, vi } from "vitest";
import { currentMonthInBrowser, dateLabel, instantLabel, nextMonth, previousMonth } from "../app/dates";

// Months, days and instants of "Mis gastos" and the detail (D-81). The
// browser's time zone is Europe/Madrid in every test (setup-timezone.ts).

afterEach(() => {
  vi.useRealTimers();
});

describe("previousMonth y nextMonth", () => {
  it.each([
    ["2027-01", "2026-12"],
    ["2026-12", "2026-11"],
  ])("el anterior a %s es %s", (month, previous) => {
    expect(previousMonth(month)).toBe(previous);
  });

  it.each([
    ["2026-12", "2027-01"],
    ["2026-11", "2026-12"],
  ])("el siguiente a %s es %s", (month, next) => {
    expect(nextMonth(month)).toBe(next);
  });
});

describe("currentMonthInBrowser", () => {
  it("es el mes local del navegador, también en la última hora del año", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 9, 10, 0) });
    expect(currentMonthInBrowser()).toBe("2026-12");

    vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
    expect(currentMonthInBrowser()).toBe("2026-12");

    vi.setSystemTime(new Date(2027, 0, 1, 0, 0));
    expect(currentMonthInBrowser()).toBe("2027-01");
  });
});

describe("dateLabel", () => {
  it.each([
    ["2026-12-05", "05/12/2026"],
    ["2027-01-31", "31/01/2027"],
  ])("%s es %s", (date, label) => {
    expect(dateLabel(date)).toBe(label);
  });
});

describe("instantLabel", () => {
  it("muestra fecha y hora en la zona del navegador", () => {
    expect(instantLabel("2026-12-09T09:30:00.000Z")).toEqual({ date: "09/12/2026", time: "10:30" });
  });

  it("a cada lado de la medianoche de Madrid en fin de año", () => {
    expect(instantLabel("2026-12-31T22:59:00.000Z")).toEqual({ date: "31/12/2026", time: "23:59" });
    expect(instantLabel("2026-12-31T23:00:00.000Z")).toEqual({ date: "01/01/2027", time: "00:00" });
  });

  it("en verano, con la hora de Madrid dos horas por delante de UTC", () => {
    expect(instantLabel("2026-07-15T21:45:00.000Z")).toEqual({ date: "15/07/2026", time: "23:45" });
  });
});
