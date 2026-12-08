import { isYearMonth, monthOf, previousMonth, type YearMonth } from "./calendar.js";

/** One of the two first managers, ready to store: e-mail normalized, password hashed. */
export interface NewManager {
  name: string;
  email: string;
  passwordHash: string;
}

export type InstallOutcome = "installed" | "already-installed";

/** Port: the installation data and its two first accounts. Implemented in infrastructure. */
export interface InstallationRepository {
  hasAccounts(): Promise<boolean>;
  /**
   * In one transaction: if any account exists, changes nothing and returns
   * "already-installed"; otherwise creates both managers (active, temporary
   * password) and the installation row. Two concurrent calls leave at most
   * one installation.
   */
  install(data: { managers: [NewManager, NewManager]; startMonth: YearMonth }): Promise<InstallOutcome>;
}

export type StartMonthResult = { ok: true; month: YearMonth } | { ok: false; allowed: [YearMonth, YearMonth] };

/**
 * Start month of the installation (D-28): the current month in the
 * installation's time zone by default. A requested month is accepted only if
 * it is the current month or the previous one (decided by the person).
 */
export function resolveStartMonth(requested: string | undefined, now: Date, timeZone: string): StartMonthResult {
  const current = monthOf(now, timeZone);
  const previous = previousMonth(current);
  if (requested === undefined) return { ok: true, month: current };
  if (isYearMonth(requested) && (requested === current || requested === previous)) return { ok: true, month: requested };
  return { ok: false, allowed: [current, previous] };
}
