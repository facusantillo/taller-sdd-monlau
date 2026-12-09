import { type RequestHandler, type Response, Router } from "express";
import { z } from "zod";
import type { CountPendingForReview } from "../application/count-pending-for-review.js";
import type { DecideExpense, Decision } from "../application/decide-expense.js";
import type { DeleteExpense } from "../application/delete-expense.js";
import type { GetExpense } from "../application/get-expense.js";
import type { ListExpenses, ListScope } from "../application/list-expenses.js";
import type { RegisterExpense } from "../application/register-expense.js";
import type { UpdateExpense } from "../application/update-expense.js";
import { isYearMonth } from "../domain/calendar.js";
import type { Expense, ExpenseDetail, ExpenseViolation } from "../domain/expenses.js";
import { sendError } from "./errors.js";
import { requireManager, sendManagersOnly } from "./require-manager.js";
import { currentSession } from "./require-session.js";
import { type FieldError, type ParsedBody, parseBody, sendValidationError } from "./validation.js";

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

/**
 * The query of the list (D-77). period is required unless status is PENDING
 * (every pending expense, of any period); parseBody turns an absent period
 * into REQUIRED and a malformed one into INVALID. A repeated key arrives as an
 * array, which is not text: INVALID. authorId is the id of a person, a UUID,
 * and only goes with the team's list: with scope=mine it is INVALID (D-98).
 */
const listQuery = z
  .object({
    period: z.string().refine(isYearMonth).optional(),
    status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
    scope: z.enum(["mine", "all"]).optional(),
    authorId: z.uuid().optional(),
  })
  .superRefine((query, ctx) => {
    if (query.period === undefined && query.status !== "PENDING") {
      ctx.addIssue({ code: "custom", path: ["period"], message: "period is required unless status is PENDING" });
    }
    if (query.authorId !== undefined && query.scope === "mine") {
      ctx.addIssue({ code: "custom", path: ["authorId"], message: "authorId does not go with scope=mine" });
    }
  });

// status, scope and authorId are optional, so they never give REQUIRED: their
// REQUIRED text only repeats INVALID, because FieldMessages asks for both.
const AUTHOR_ID_INVALID = "authorId debe ser el id de una persona y no se combina con scope=mine.";
const LIST_QUERY_MESSAGES = {
  period: { REQUIRED: "Indica el periodo con la forma AAAA-MM.", INVALID: "El periodo debe ser un mes con la forma AAAA-MM." },
  status: {
    REQUIRED: "El estado debe ser PENDING, APPROVED o REJECTED.",
    INVALID: "El estado debe ser PENDING, APPROVED o REJECTED.",
  },
  scope: { REQUIRED: "El ámbito debe ser mine o all.", INVALID: "El ámbito debe ser mine o all." },
  authorId: { REQUIRED: AUTHOR_ID_INVALID, INVALID: AUTHOR_ID_INVALID },
};

/**
 * The detail of an expense (D-80, D-93): its shape in every answer, plus its
 * updatedAt (the version a manager reviews, D-36) and its history in
 * chronological order.
 */
export function toExpenseDetailResponse(expense: ExpenseDetail) {
  return {
    ...toExpenseResponse(expense),
    updatedAt: expense.updatedAt.toISOString(),
    history: expense.history.map(({ type, actor, at, reason }) => ({ type, actor, at: at.toISOString(), reason })),
  };
}

/** The id column is a UUID: anything else is answered as an expense that does not exist (D-79). */
const expenseId = z.uuid();

/** Who asks, for the rules of who sees or changes what (D-21, D-82). */
function viewerOf(res: Response) {
  const { profile } = currentSession(res);
  return { id: profile.id, role: profile.role };
}

const sendExpenseNotFound = (res: Response) => sendError(res, 404, "NOT_FOUND", "El gasto no existe.");

/**
 * The body of a decision (D-93): the updatedAt of the detail reviewed, an ISO
 * 8601 instant with its offset (a bare date or a number is INVALID); to
 * reject, also the reason, whose rules the domain checks (D-89). Unknown keys
 * are dropped.
 */
const decisionBody = z.object({ updatedAt: z.iso.datetime({ offset: true }) });
const rejectBody = decisionBody.extend({ reason: z.string().min(1) });

const UPDATED_AT_MESSAGES = {
  REQUIRED: "Indica el updatedAt del gasto que has revisado.",
  INVALID: "updatedAt debe ser un instante ISO 8601.",
};
const REASON_MESSAGES = {
  REQUIRED: "Escribe el motivo del rechazo.",
  INVALID: "El motivo debe ser un texto.",
  REASON_LENGTH: "El motivo no puede tener más de 500 caracteres.",
};
// The order of the details: reason, then updatedAt.
const APPROVE_MESSAGES = { updatedAt: UPDATED_AT_MESSAGES };
const REJECT_MESSAGES = { reason: { REQUIRED: REASON_MESSAGES.REQUIRED, INVALID: REASON_MESSAGES.INVALID }, updatedAt: UPDATED_AT_MESSAGES };

/** The texts of each decision, by action (D-93). */
const DECISION_TEXTS = {
  approve: { ownExpense: "No puedes aprobar un gasto tuyo.", invalidState: "Solo se puede aprobar un gasto Pendiente." },
  reject: { ownExpense: "No puedes rechazar un gasto tuyo.", invalidState: "Solo se puede rechazar un gasto Pendiente." },
} as const;
const EXPENSE_CHANGED_MESSAGE = "El gasto ha cambiado desde que lo revisaste. Vuelve a abrirlo antes de decidir.";

/** The body of a decision, checked by its shape (D-93): what is decided and the version reviewed. */
function parseDecision(action: "approve" | "reject", body: unknown): ParsedBody<{ decision: Decision; seenUpdatedAt: Date }> {
  if (action === "approve") {
    const parsed = parseBody(decisionBody, body, APPROVE_MESSAGES);
    return parsed.ok ? { ok: true, data: { decision: { kind: "approve" }, seenUpdatedAt: new Date(parsed.data.updatedAt) } } : parsed;
  }
  const parsed = parseBody(rejectBody, body, REJECT_MESSAGES);
  return parsed.ok
    ? { ok: true, data: { decision: { kind: "reject", reason: parsed.data.reason }, seenUpdatedAt: new Date(parsed.data.updatedAt) } }
    : parsed;
}

export interface ExpensesRouterDependencies {
  registerExpense: RegisterExpense;
  listExpenses: ListExpenses;
  getExpense: GetExpense;
  updateExpense: UpdateExpense;
  deleteExpense: DeleteExpense;
  decideExpense: DecideExpense;
  countPendingForReview: CountPendingForReview;
  /** The default instance: a temporary password gets 403 PASSWORD_CHANGE_REQUIRED (D-65). */
  requireSession: RequestHandler;
}

/**
 * The expenses of the team, for any person with a session (D-65):
 * - POST /api/v1/expenses records an expense of one's own (RF-01 to RF-03);
 *   the author is always the person of the session.
 * - GET /api/v1/expenses lists one's own expenses (RF-10, D-77, D-78) or,
 *   for a manager, the team's, or one person's with authorId (RF-11, D-97,
 *   D-98): first the shape of the query (400), then the scope permission (403).
 * - GET /api/v1/expenses/{id} shows an expense with its history to its author
 *   and to any manager (RF-09); for anyone else it does not exist (RF-12).
 * - PUT /api/v1/expenses/{id} edits a PENDING expense of one's own (RF-04,
 *   D-85): first a malformed id (404) and the shape of the body (400), then
 *   who may and in which state (404, 403, 409), then the rules (400).
 * - DELETE /api/v1/expenses/{id} deletes a PENDING expense of one's own with
 *   its history (RF-05, D-34, D-85), with the same 404, 403 and 409.
 * - POST /api/v1/expenses/{id}/approve and /reject: a manager decides on a
 *   PENDING expense of another person (RF-06, RF-07, D-93): first the role
 *   (403 FORBIDDEN), a malformed id (404) and the body (400), then the
 *   expense (404, 403 OWN_EXPENSE, 409 INVALID_STATE, 409 EXPENSE_CHANGED).
 * - GET /api/v1/expenses/pending-count: how many PENDING expenses of other
 *   people wait for the manager (RF-11, D-99, D-100); 403 FORBIDDEN to a member.
 */
export function expensesRouter({
  registerExpense,
  listExpenses,
  getExpense,
  updateExpense,
  deleteExpense,
  decideExpense,
  countPendingForReview,
  requireSession,
}: ExpensesRouterDependencies): Router {
  const router = Router();

  router.get("/expenses", requireSession, async (req, res) => {
    const query = parseBody(listQuery, req.query, LIST_QUERY_MESSAGES);
    if (!query.ok) {
      sendValidationError(res, query.details);
      return;
    }

    // authorId without scope asks for the team's list, of that person (D-98).
    const { period, status, scope = query.data.authorId === undefined ? "mine" : "all", authorId } = query.data;
    const whose: ListScope = scope === "mine" ? { scope } : { scope, authorId };
    const result = await listExpenses({ viewer: viewerOf(res), ...whose, period, status });
    switch (result.kind) {
      case "ok":
        res.json({ expenses: result.expenses.map(toExpenseResponse) });
        return;
      case "forbidden":
        sendError(res, 403, "FORBIDDEN", "No tienes permiso para ver los gastos de otras personas.");
        return;
    }
  });

  // Before /expenses/:id, or pending-count would be taken for an id (D-100).
  router.get("/expenses/pending-count", requireSession, requireManager, async (_req, res) => {
    const result = await countPendingForReview({ viewer: viewerOf(res) });
    switch (result.kind) {
      case "ok":
        res.json({ count: result.count });
        return;
      case "forbidden":
        sendManagersOnly(res);
        return;
    }
  });

  router.get("/expenses/:id", requireSession, async (req, res) => {
    const id = expenseId.safeParse(req.params.id);
    if (!id.success) {
      sendExpenseNotFound(res);
      return;
    }

    const result = await getExpense({ viewer: viewerOf(res), id: id.data });
    switch (result.kind) {
      case "ok":
        res.json(toExpenseDetailResponse(result.expense));
        return;
      case "not-found":
        sendExpenseNotFound(res);
        return;
    }
  });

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

  router.put("/expenses/:id", requireSession, async (req, res) => {
    const id = expenseId.safeParse(req.params.id);
    if (!id.success) {
      sendExpenseNotFound(res);
      return;
    }
    const body = parseBody(expenseBody, req.body, SHAPE_MESSAGES);
    if (!body.ok) {
      sendValidationError(res, body.details);
      return;
    }

    const result = await updateExpense({ actor: viewerOf(res), id: id.data, data: body.data });
    switch (result.kind) {
      case "ok":
        res.json(toExpenseResponse(result.expense));
        return;
      case "invalid":
        sendValidationError(res, result.violations.map(toFieldError));
        return;
      case "not-found":
        sendExpenseNotFound(res);
        return;
      case "not-author":
        sendError(res, 403, "NOT_AUTHOR", "Solo quien apuntó el gasto puede editarlo.");
        return;
      case "invalid-state":
        sendError(res, 409, "INVALID_STATE", "Solo se puede editar un gasto Pendiente.");
        return;
    }
  });

  router.delete("/expenses/:id", requireSession, async (req, res) => {
    const id = expenseId.safeParse(req.params.id);
    if (!id.success) {
      sendExpenseNotFound(res);
      return;
    }

    const result = await deleteExpense({ actor: viewerOf(res), id: id.data });
    switch (result.kind) {
      case "ok":
        res.status(204).end();
        return;
      case "not-found":
        sendExpenseNotFound(res);
        return;
      case "not-author":
        sendError(res, 403, "NOT_AUTHOR", "Solo quien apuntó el gasto puede borrarlo.");
        return;
      case "invalid-state":
        sendError(res, 409, "INVALID_STATE", "Solo se puede borrar un gasto Pendiente.");
        return;
    }
  });

  for (const action of ["approve", "reject"] as const) {
    router.post(`/expenses/:id/${action}`, requireSession, requireManager, async (req, res) => {
      const id = expenseId.safeParse(req.params.id);
      if (!id.success) {
        sendExpenseNotFound(res);
        return;
      }
      const body = parseDecision(action, req.body);
      if (!body.ok) {
        sendValidationError(res, body.details);
        return;
      }

      const result = await decideExpense({ actor: viewerOf(res), id: id.data, ...body.data });
      const texts = DECISION_TEXTS[action];
      switch (result.kind) {
        case "ok":
          res.json(toExpenseDetailResponse(result.expense));
          return;
        case "invalid":
          sendValidationError(
            res,
            result.violations.map(({ field, code }) => ({ field, code, message: REASON_MESSAGES[code] })),
          );
          return;
        case "forbidden":
          sendManagersOnly(res);
          return;
        case "not-found":
          sendExpenseNotFound(res);
          return;
        case "own-expense":
          sendError(res, 403, "OWN_EXPENSE", texts.ownExpense);
          return;
        case "invalid-state":
          sendError(res, 409, "INVALID_STATE", texts.invalidState);
          return;
        case "changed":
          sendError(res, 409, "EXPENSE_CHANGED", EXPENSE_CHANGED_MESSAGE);
          return;
      }
    });
  }

  return router;
}
