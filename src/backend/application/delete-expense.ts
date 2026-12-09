import type { Role } from "../domain/accounts.js";
import { checkCorrection, type ExpenseRepository } from "../domain/expenses.js";

export interface DeleteExpenseInput {
  /** The person of the session. */
  actor: { id: string; role: Role };
  id: string;
}

export type DeleteExpenseResult = { kind: "ok" } | { kind: "not-found" } | { kind: "not-author" } | { kind: "invalid-state" };

export type DeleteExpense = (input: DeleteExpenseInput) => Promise<DeleteExpenseResult>;

export interface DeleteExpenseDependencies {
  expenses: ExpenseRepository;
}

/**
 * Deletes a PENDING expense of the person of the session with its whole
 * history (RF-05, D-13, D-34, D-84). Who may and in which state is the rule of
 * the edit (D-82). The write only happens if the expense is still PENDING
 * (D-36, D-83).
 */
export function createDeleteExpense({ expenses }: DeleteExpenseDependencies): DeleteExpense {
  return async ({ actor, id }) => {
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

    const written = await expenses.delete(id);
    switch (written.kind) {
      case "done":
        return { kind: "ok" };
      case "gone":
        return { kind: "not-found" };
      case "not-pending":
        return { kind: "invalid-state" };
    }
  };
}
