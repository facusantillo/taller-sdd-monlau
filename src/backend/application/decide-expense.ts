import type { Role } from "../domain/accounts.js";
import type { Clock } from "../domain/clock.js";
import { checkDecision, checkReason, type ExpenseDetail, type ExpenseRepository, type ReasonCheck } from "../domain/expenses.js";

/** What a manager decides: approve, or reject with a reason (RF-06, RF-07). */
export type Decision = { kind: "approve" } | { kind: "reject"; reason: string };

export interface DecideExpenseInput {
  /** The person of the session. */
  actor: { id: string; role: Role };
  id: string;
  decision: Decision;
  /** The updatedAt of the detail the manager reviewed (D-36). */
  seenUpdatedAt: Date;
}

export type ReasonViolation = { field: "reason"; code: Extract<ReasonCheck, { ok: false }>["code"] };

export type DecideExpenseResult =
  | { kind: "ok"; expense: ExpenseDetail }
  | { kind: "invalid"; violations: ReasonViolation[] }
  | { kind: "forbidden" }
  | { kind: "not-found" }
  | { kind: "own-expense" }
  | { kind: "invalid-state" }
  | { kind: "changed" };

export type DecideExpense = (input: DecideExpenseInput) => Promise<DecideExpenseResult>;

export interface DecideExpenseDependencies {
  expenses: ExpenseRepository;
  clock: Clock;
}

/**
 * Approves or rejects an expense of another person (RF-06, RF-07, D-92). The
 * reason first (it goes with the shape of the body, as the person chose), then
 * who may, in which state and on which version (D-89), then one write that
 * only happens if the expense is still PENDING and still that version (D-36,
 * D-91): if another change got there first, the answer is the one that change
 * makes true. The instant of the decision is both the event's and the new
 * updatedAt.
 */
export function createDecideExpense({ expenses, clock }: DecideExpenseDependencies): DecideExpense {
  return async ({ actor, id, decision, seenUpdatedAt }) => {
    // The order of the spec: the role before the body and the expense. Over
    // HTTP, requireManager answers first (D-90); here it keeps the same order
    // for any other caller, before the expense is even read.
    if (actor.role !== "MANAGER") return { kind: "forbidden" };

    let reason: string | null = null;
    if (decision.kind === "reject") {
      const checked = checkReason(decision.reason);
      if (!checked.ok) return { kind: "invalid", violations: [{ field: "reason", code: checked.code }] };
      reason = checked.value;
    }

    const current = await expenses.findDetail(id);
    if (!current) return { kind: "not-found" };
    switch (checkDecision(current, actor, seenUpdatedAt)) {
      case "forbidden":
        return { kind: "forbidden" };
      case "own-expense":
        return { kind: "own-expense" };
      case "not-pending":
        return { kind: "invalid-state" };
      case "changed":
        return { kind: "changed" };
      case "allowed":
        break;
    }

    const written = await expenses.decide(id, {
      type: decision.kind === "approve" ? "APPROVED" : "REJECTED",
      actorId: actor.id,
      at: clock.now(),
      reason,
      seenUpdatedAt,
    });
    switch (written.kind) {
      case "done":
        return { kind: "ok", expense: written.value };
      case "gone":
        return { kind: "not-found" };
      case "not-pending":
        return { kind: "invalid-state" };
      case "changed":
        return { kind: "changed" };
    }
  };
}
