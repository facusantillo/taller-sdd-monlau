/** A calendar month, `YYYY-MM`: the shape of accounting periods. */
export type YearMonth = string;

const YEAR_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Whether a text is a valid `YYYY-MM` month. */
export function isYearMonth(value: string): boolean {
  return YEAR_MONTH.test(value);
}

/**
 * Local month of an instant in a time zone (D-29): the installation's clock
 * decides, never UTC nor the browser.
 */
export function monthOf(instant: Date, timeZone: string): YearMonth {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(instant);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  return `${year}-${month}`;
}

/** The month before a `YYYY-MM` month. */
export function previousMonth(month: YearMonth): YearMonth {
  const match = YEAR_MONTH.exec(month);
  if (!match) throw new Error(`Mes no válido: ${month}`);
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  return monthNumber === 1 ? `${year - 1}-12` : `${year}-${String(monthNumber - 1).padStart(2, "0")}`;
}

/** The month after a `YYYY-MM` month. */
export function nextMonth(month: YearMonth): YearMonth {
  const match = YEAR_MONTH.exec(month);
  if (!match) throw new Error(`Mes no válido: ${month}`);
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  return monthNumber === 12 ? `${year + 1}-01` : `${year}-${String(monthNumber + 1).padStart(2, "0")}`;
}

/**
 * A calendar day, `YYYY-MM-DD`, without time (D-29, D-70). Kept as text in
 * every layer: as text it sorts like a date, and no time zone can shift it.
 */
export type LocalDate = string;

const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC midnight of a `YYYY-MM-DD` day; the arithmetic never depends on the process time zone. */
function utcMidnight(date: LocalDate): Date {
  return new Date(`${date}T00:00:00Z`);
}

/** Whether a text is a `YYYY-MM-DD` day that exists (no 2026-02-30). */
export function isLocalDate(value: string): boolean {
  const match = LOCAL_DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

/**
 * Local day of an instant in a time zone (D-29): "today" is
 * localDateOf(clock.now(), timeZone), never UTC nor the browser.
 */
export function localDateOf(instant: Date, timeZone: string): LocalDate {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(
    instant,
  );
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Adds (or, with a negative number, subtracts) whole days to a day. */
export function addDays(date: LocalDate, days: number): LocalDate {
  if (!isLocalDate(date)) throw new Error(`Fecha no válida: ${date}`);
  return new Date(utcMidnight(date).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** The month of a day. */
export function monthOfDate(date: LocalDate): YearMonth {
  return date.slice(0, 7);
}
