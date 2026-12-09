import { type RequestHandler, Router } from "express";
import { z } from "zod";
import type { RegisterExpense } from "../application/register-expense.js";
import type { Expense, ExpenseViolation } from "../domain/expenses.js";
import { currentSession } from "./require-session.js";
import { type FieldError, parseBody, sendValidationError } from "./validation.js";

/**
 * Validation of an expense in two steps (D-71). Here, only the shape: each
 * field is present and has its JSON type (REQUIRED or INVALID). If that fails,
 * only those details are reported. Then the domain checks every rule of every
 * field at once. Unknown keys (authorId, period, status…) are dropped: the
 * system sets them.
 */
const expenseBody = z.object({
  date: z.string().min(1),
  amountCents: z.number(),
  category: z.string().min(1),
  concept: z.string().min(1),
});

const SHAPE_MESSAGES = {
  date: { REQUIRED: "Indica la fecha del gasto.", INVALID: "La fecha debe ser un día válido con la forma AAAA-MM-DD." },
  amountCents: {
    REQUIRED: "Indica el importe.",
    INVALID: "El importe debe ser un número entero de céntimos no mayor que 2147483647.",
  },
  category: { REQUIRED: "Elige una categoría.", INVALID: "La categoría no está en la lista." },
  concept: { REQUIRED: "Escribe el concepto.", INVALID: "El concepto debe ser un texto." },
};

const RULE_MESSAGES: { [F in ExpenseViolation["field"]]: Record<Extract<ExpenseViolation, { field: F }>["code"], string> } = {
  date: {
    INVALID: SHAPE_MESSAGES.date.INVALID,
    DATE_IN_FUTURE: "La fecha no puede ser posterior a hoy.",
    DATE_TOO_OLD: "La fecha no puede tener más de 90 días.",
  },
  amountCents: {
    INVALID: SHAPE_MESSAGES.amountCents.INVALID,
    AMOUNT_NOT_POSITIVE: "El importe tiene que ser mayor que cero.",
  },
  category: { UNKNOWN_CATEGORY: "La categoría no está en la lista." },
  concept: {
    REQUIRED: SHAPE_MESSAGES.concept.REQUIRED,
    CONCEPT_LENGTH: "El concepto admite como máximo 200 caracteres.",
  },
};

function toFieldError(violation: ExpenseViolation): FieldError {
  const messages: Record<string, string> = RULE_MESSAGES[violation.field];
  return { field: violation.field, code: violation.code, message: messages[violation.code]! };
}

/** The shape of an expense in every answer of the API (D-74). */
export function toExpenseResponse(expense: Expense) {
  const { id, date, amountCents, category, concept, period, status, author, createdAt } = expense;
  return { id, date, amountCents, category, concept, period, status, author, createdAt: createdAt.toISOString() };
}

export interface ExpensesRouterDependencies {
  registerExpense: RegisterExpense;
  /** The default instance: a temporary password gets 403 PASSWORD_CHANGE_REQUIRED (D-65). */
  requireSession: RequestHandler;
}

/**
 * POST /api/v1/expenses: any person with a session, manager or member, records
 * an expense of their own (RF-01 to RF-03). The author is always the person of
 * the session.
 */
export function expensesRouter({ registerExpense, requireSession }: ExpensesRouterDependencies): Router {
  const router = Router();

  router.post("/expenses", requireSession, async (req, res) => {
    const body = parseBody(expenseBody, req.body, SHAPE_MESSAGES);
    if (!body.ok) {
      sendValidationError(res, body.details);
      return;
    }

    const { profile } = currentSession(res);
    const result = await registerExpense({ authorId: profile.id, data: body.data });
    switch (result.kind) {
      case "ok":
        res.status(201).json(toExpenseResponse(result.expense));
        return;
      case "invalid":
        sendValidationError(res, result.violations.map(toFieldError));
        return;
    }
  });

  return router;
}
