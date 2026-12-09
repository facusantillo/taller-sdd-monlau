import { type LocalDate, monthOfDate, nextMonth, type YearMonth } from "./calendar.js";

/** What decides whether a month is open (D-35). */
export interface PeriodState {
  /** First accounting period of the installation (D-28). */
  startMonth: YearMonth;
  /** Months with a closure. Always empty until period close arrives (S-07). */
  closedMonths: ReadonlySet<YearMonth>;
}

/** Port: the start month and the closed months. Implemented in infrastructure. */
export interface PeriodRepository {
  state(): Promise<PeriodState>;
}

/** A month is open if it is not before the start month and has no closure (D-35). */
export function isOpen(month: YearMonth, state: PeriodState): boolean {
  return month >= state.startMonth && !state.closedMonths.has(month);
}

/**
 * Accounting period of an expense (RF-03, D-11, D-72): the month of its date if
 * open, otherwise the first open month after it. Months before the start month
 * count as closed, so an older date goes to the start month. The date itself
 * never changes.
 */
export function assignPeriod(date: LocalDate, state: PeriodState): YearMonth {
  const dateMonth = monthOfDate(date);
  let month = dateMonth > state.startMonth ? dateMonth : state.startMonth;
  while (!isOpen(month, state)) month = nextMonth(month);
  return month;
}
