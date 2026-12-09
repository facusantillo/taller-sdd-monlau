import { localDateOf } from "../domain/calendar.js";
import type { Clock } from "../domain/clock.js";
import { checkExpenseData, type Expense, type ExpenseInput, type ExpenseRepository, type ExpenseViolation } from "../domain/expenses.js";
import { assignPeriod, type PeriodRepository } from "../domain/periods.js";

export interface RegisterExpenseInput {
  /** Always the person of the session: nobody records an expense for someone else. */
  authorId: string;
  data: ExpenseInput;
}

export type RegisterExpenseResult = { kind: "ok"; expense: Expense } | { kind: "invalid"; violations: ExpenseViolation[] };

export type RegisterExpense = (input: RegisterExpenseInput) => Promise<RegisterExpenseResult>;

export interface RegisterExpenseDependencies {
  expenses: ExpenseRepository;
  periods: PeriodRepository;
  clock: Clock;
  /** Time zone of the installation (D-29): it decides what "today" is. */
  timeZone: string;
}

/**
 * Records an expense of the person of the session (RF-01 to RF-03, D-74):
 * checks its rules against today in the installation's time zone, assigns its
 * period and stores it as PENDING with its CREATED event, all at the same
 * instant of the injected clock.
 */
export function createRegisterExpense({ expenses, periods, clock, timeZone }: RegisterExpenseDependencies): RegisterExpense {
  return async ({ authorId, data }) => {
    const now = clock.now();
    const checked = checkExpenseData(data, localDateOf(now, timeZone));
    if (!checked.ok) return { kind: "invalid", violations: checked.violations };

    const period = assignPeriod(checked.value.date, await periods.state());
    const expense = await expenses.create({ ...checked.value, authorId, period, createdAt: now });
    return { kind: "ok", expense };
  };
}
