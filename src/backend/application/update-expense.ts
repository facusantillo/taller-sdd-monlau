import type { Role } from "../domain/accounts.js";
import { localDateOf } from "../domain/calendar.js";
import type { Clock } from "../domain/clock.js";
import {
  checkCorrection,
  checkExpenseData,
  type Expense,
  type ExpenseInput,
  type ExpenseRepository,
  type ExpenseViolation,
} from "../domain/expenses.js";
import { assignPeriod, type PeriodRepository } from "../domain/periods.js";

export interface UpdateExpenseInput {
  /** The person of the session. */
  actor: { id: string; role: Role };
  id: string;
  data: ExpenseInput;
}

export type UpdateExpenseResult =
  | { kind: "ok"; expense: Expense }
  | { kind: "invalid"; violations: ExpenseViolation[] }
  | { kind: "not-found" }
  | { kind: "not-author" }
  | { kind: "invalid-state" };

export type UpdateExpense = (input: UpdateExpenseInput) => Promise<UpdateExpenseResult>;

export interface UpdateExpenseDependencies {
  expenses: ExpenseRepository;
  periods: PeriodRepository;
  clock: Clock;
  /** Time zone of the installation (D-29): it decides what "today" is. */
  timeZone: string;
}

/**
 * Edits a PENDING expense of the person of the session (RF-04, D-11, D-13,
 * D-84). First who may and in which state (D-82), then the rules of the data
 * counted from today, the day of the edit (D-11), then the period recalculated
 * with the rule of the record (RF-03). The write only happens if the expense
 * is still PENDING (D-36, D-83): if another change got there first, the
 * answer is the one that change makes true. No event is added (D-16).
 */
export function createUpdateExpense({ expenses, periods, clock, timeZone }: UpdateExpenseDependencies): UpdateExpense {
  return async ({ actor, id, data }) => {
    const current = await expenses.findDetail(id);
    if (!current) return { kind: "not-found" };
    switch (checkCorrection(current, actor)) {
      case "not-found":
        return { kind: "not-found" };
      case "not-author":
        return { kind: "not-author" };
      case "not-pending":
        return { kind: "invalid-state" };
      case "allowed":
        break;
    }

    const now = clock.now();
    const checked = checkExpenseData(data, localDateOf(now, timeZone));
    if (!checked.ok) return { kind: "invalid", violations: checked.violations };

    const period = assignPeriod(checked.value.date, await periods.state());
    const written = await expenses.update(id, { ...checked.value, period, updatedAt: now });
    switch (written.kind) {
      case "done":
        return { kind: "ok", expense: written.value };
      case "gone":
        return { kind: "not-found" };
      case "not-pending":
        return { kind: "invalid-state" };
    }
  };
}
