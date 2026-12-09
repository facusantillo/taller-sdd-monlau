import { describe, expect, it } from "vitest";
import { addDays, isLocalDate, localDateOf, monthOfDate, nextMonth } from "../../domain/calendar.js";

// Calendar days as AAAA-MM-DD text (D-70), with the clock fixed at the day,
// month and year edges in Europe/Madrid (G-05).

const MADRID = "Europe/Madrid";

describe("isLocalDate", () => {
  it.each(["2026-02-28", "2028-02-29", "2026-12-31", "2027-01-01"])("acepta el día real %s", (value) => {
    expect(isLocalDate(value)).toBe(true);
  });

  it.each(["2026-02-29", "2026-02-30", "2026-04-31", "2026-13-01", "2026-00-10", "2026-12-00"])(
    "rechaza el día inexistente %s",
    (value) => {
      expect(isLocalDate(value)).toBe(false);
    },
  );

  it.each(["05/12/2026", "2026-12-05T10:00:00Z", "2026-1-05", "20261205", "", " 2026-12-05"])(
    "rechaza la forma %j",
    (value) => {
      expect(isLocalDate(value)).toBe(false);
    },
  );
});

describe("localDateOf", () => {
  it("en invierno, 2026-12-31T22:59:59Z todavía es 31 de diciembre en Madrid", () => {
    expect(localDateOf(new Date("2026-12-31T22:59:59Z"), MADRID)).toBe("2026-12-31");
  });

  it("en invierno, 2026-12-31T23:00:00Z ya es 1 de enero de 2027 en Madrid, pero no en UTC", () => {
    const instant = new Date("2026-12-31T23:00:00Z");

    expect(localDateOf(instant, MADRID)).toBe("2027-01-01");
    expect(localDateOf(instant, "UTC")).toBe("2026-12-31");
  });

  it("en verano, 2026-07-31T21:59:59Z todavía es 31 de julio en Madrid", () => {
    expect(localDateOf(new Date("2026-07-31T21:59:59Z"), MADRID)).toBe("2026-07-31");
  });

  it("en verano, 2026-07-31T22:00:00Z ya es 1 de agosto en Madrid", () => {
    expect(localDateOf(new Date("2026-07-31T22:00:00Z"), MADRID)).toBe("2026-08-01");
  });
});

describe("addDays", () => {
  it("2026-12-09 menos 90 días es 2026-09-10", () => {
    expect(addDays("2026-12-09", -90)).toBe("2026-09-10");
  });

  it("cruza el fin de mes y de año", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("respeta el 29 de febrero de los años bisiestos", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("sumar cero días devuelve el mismo día", () => {
    expect(addDays("2026-12-09", 0)).toBe("2026-12-09");
  });
});

describe("monthOfDate", () => {
  it("da el mes de un día", () => {
    expect(monthOfDate("2026-11-30")).toBe("2026-11");
    expect(monthOfDate("2027-01-01")).toBe("2027-01");
  });
});

describe("nextMonth", () => {
  it("de diciembre pasa a enero del año siguiente", () => {
    expect(nextMonth("2026-12")).toBe("2027-01");
  });

  it("de enero pasa a febrero", () => {
    expect(nextMonth("2026-01")).toBe("2026-02");
  });
});
