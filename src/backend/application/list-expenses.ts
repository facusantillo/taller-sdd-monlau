import type { Role } from "../domain/accounts.js";
import type { YearMonth } from "../domain/calendar.js";
import type { Expense, ExpenseRepository, ExpenseStatus } from "../domain/expenses.js";

export interface ListExpensesInput {
  /** The person of the session. */
  viewer: { id: string; role: Role };
  scope: "mine" | "all";
  authorId?: string | undefined;
  /** Absent only together with status PENDING: the API enforces it (D-77). */
  period?: YearMonth | undefined;
  status?: ExpenseStatus | undefined;
}

export type ListExpensesResult = { kind: "ok"; expenses: Expense[] } | { kind: "forbidden" };

export type ListExpenses = (input: ListExpensesInput) => Promise<ListExpensesResult>;

export interface ListExpensesDependencies {
  expenses: ExpenseRepository;
}

/**
 * Lists the expenses of the person of the session (RF-10, D-78): of one
 * period, or every PENDING one, optionally by status. The author always comes
 * from the session.
 */
export function createListExpenses({ expenses }: ListExpensesDependencies): ListExpenses {
  return async ({ viewer, scope, authorId, period, status }) => {
    // Everyone's expenses (scope all) or someone else's (authorId) are for
    // managers only (D-21), and their list does not exist yet: forbidden for
    // every role until add-pending-review-list (#26) opens it to managers.
    if (scope === "all" || authorId !== undefined) return { kind: "forbidden" };
    return { kind: "ok", expenses: await expenses.list({ authorId: viewer.id, period, status }) };
  };
}
