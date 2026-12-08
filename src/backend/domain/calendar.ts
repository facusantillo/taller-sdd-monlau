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
