// Calendar days as `YYYY-MM-DD` text and months as `YYYY-MM`, as the API sends them.

/**
 * Today in the browser's own clock: only the value the expense form proposes.
 * The API decides what "today" is in the installation's time zone (D-29, D-75).
 */
export function todayInBrowser(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const MONTH_LABEL = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });

/** A month in Spanish: "2026-12" → "diciembre de 2026". */
export function monthLabel(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return MONTH_LABEL.format(new Date(Date.UTC(year!, monthNumber! - 1, 1)));
}

/** The month of a day: "2026-11-20" → "2026-11". */
export function monthOfDate(date: string): string {
  return date.slice(0, 7);
}
