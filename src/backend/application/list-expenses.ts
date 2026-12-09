import type { Role } from "../domain/accounts.js";
import type { YearMonth } from "../domain/calendar.js";
import type { Expense, ExpenseRepository, ExpenseStatus } from "../domain/expenses.js";

/**
 * Whose expenses: one's own (scope mine), or the team's (scope all), of one
 * person with authorId. The API resolves the scope and never sends authorId
 * with scope mine (D-98).
 */
export type ListScope = { scope: "mine" } | { scope: "all"; authorId?: string | undefined };

export type ListExpensesInput = ListScope & {
  /** The person of the session. */
  viewer: { id: string; role: Role };
  /** Absent only together with status PENDING: the API enforces it (D-77). */
  period?: YearMonth | undefined;
  status?: ExpenseStatus | undefined;
};

export type ListExpensesResult = { kind: "ok"; expenses: Expense[] } | { kind: "forbidden" };

export type ListExpenses = (input: ListExpensesInput) => Promise<ListExpensesResult>;

export interface ListExpensesDependencies {
  expenses: ExpenseRepository;
}

/**
 * Lists expenses of one period, or every PENDING one, optionally by status
 * (D-77, D-79): one's own (RF-10, D-78), with the author from the session; or,
 * for a manager, the whole team's or one person's (RF-11, D-97). A member
 * asking for the team's list is forbidden before the repository is asked (D-21).
 */
export function createListExpenses({ expenses }: ListExpensesDependencies): ListExpenses {
  return async (input) => {
    const { viewer, period, status } = input;
    if (input.scope === "mine") return { kind: "ok", expenses: await expenses.list({ authorId: viewer.id, period, status }) };
    if (viewer.role !== "MANAGER") return { kind: "forbidden" };
    return { kind: "ok", expenses: await expenses.list({ authorId: input.authorId, period, status }) };
  };
}
