// Calendar days as `YYYY-MM-DD` text and months as `YYYY-MM`, as the API sends them.

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Today in the browser's own clock: only the value the expense form proposes.
 * The API decides what "today" is in the installation's time zone (D-29, D-75).
 */
export function todayInBrowser(): string {
  const now = new Date();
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

/** The browser's current month: where "Mis gastos" opens and the limit of "Mes siguiente" (D-81). */
export function currentMonthInBrowser(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

/** The month before: "2027-01" → "2026-12". */
export function previousMonth(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return monthNumber === 1 ? `${year! - 1}-12` : `${year}-${pad(monthNumber! - 1)}`;
}

/** The month after: "2026-12" → "2027-01". */
export function nextMonth(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return monthNumber === 12 ? `${year! + 1}-01` : `${year}-${pad(monthNumber! + 1)}`;
}

/** A calendar day as it is read in Spain: "2026-12-05" → "05/12/2026". Pure text: no time zone can move it. */
export function dateLabel(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

const INSTANT_PARTS = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** An instant of the API in the browser's own time zone (D-81): "2026-12-09T09:30:00Z" → 09/12/2026, 10:30 in Madrid. */
export function instantLabel(iso: string): { date: string; time: string } {
  const parts = Object.fromEntries(INSTANT_PARTS.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return { date: `${parts.day}/${parts.month}/${parts.year}`, time: `${parts.hour}:${parts.minute}` };
}
