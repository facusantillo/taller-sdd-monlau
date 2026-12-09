import type { Role } from "../domain/accounts.js";
import { canSeeExpense, type ExpenseDetail, type ExpenseRepository } from "../domain/expenses.js";

export interface GetExpenseInput {
  /** The person of the session. */
  viewer: { id: string; role: Role };
  id: string;
}

export type GetExpenseResult = { kind: "ok"; expense: ExpenseDetail } | { kind: "not-found" };

export type GetExpense = (input: GetExpenseInput) => Promise<GetExpenseResult>;

export interface GetExpenseDependencies {
  expenses: ExpenseRepository;
}

/**
 * The detail of an expense with its history (RF-09, D-78). An expense the
 * viewer may not see is the same result as one that does not exist, so its
 * existence is never revealed (RF-12, D-21, D-37).
 */
export function createGetExpense({ expenses }: GetExpenseDependencies): GetExpense {
  return async ({ viewer, id }) => {
    const expense = await expenses.findDetail(id);
    if (!expense || !canSeeExpense(expense, viewer)) return { kind: "not-found" };
    return { kind: "ok", expense };
  };
}
