import type { Role } from "../domain/accounts.js";
import type { ExpenseRepository } from "../domain/expenses.js";

export interface CountPendingForReviewInput {
  /** The person of the session. */
  viewer: { id: string; role: Role };
}

export type CountPendingForReviewResult = { kind: "ok"; count: number } | { kind: "forbidden" };

export type CountPendingForReview = (input: CountPendingForReviewInput) => Promise<CountPendingForReviewResult>;

export interface CountPendingForReviewDependencies {
  expenses: ExpenseRepository;
}

/**
 * How many PENDING expenses of other people, of any period, wait for the
 * manager's decision (RF-11, D-05, D-99). Their own never count: nobody
 * decides on their own expenses (D-20). A member is forbidden here too, as a
 * defence in depth behind requireManager (D-92).
 */
export function createCountPendingForReview({ expenses }: CountPendingForReviewDependencies): CountPendingForReview {
  return async ({ viewer }) => {
    if (viewer.role !== "MANAGER") return { kind: "forbidden" };
    return { kind: "ok", count: await expenses.countPendingExcept(viewer.id) };
  };
}
