import { afterEach, describe, expect, it, vi } from "vitest";
import { monthLabel, todayInBrowser } from "../app/dates";

afterEach(() => {
  vi.useRealTimers();
});

describe("todayInBrowser", () => {
  it("es el día local del navegador", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 9, 10, 0) });

    expect(todayInBrowser()).toBe("2026-12-09");
  });

  it("a las 23:59 locales sigue siendo ese día, y a las 00:00 ya es el siguiente", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 31, 23, 59) });
    expect(todayInBrowser()).toBe("2026-12-31");

    vi.setSystemTime(new Date(2027, 0, 1, 0, 0));
    expect(todayInBrowser()).toBe("2027-01-01");
  });
});

describe("monthLabel", () => {
  it.each([
    ["2026-12", "diciembre de 2026"],
    ["2027-01", "enero de 2027"],
  ])("%s es %j", (month, label) => {
    expect(monthLabel(month)).toBe(label);
  });
});
