import type { Role } from "./accounts.js";
import { addDays, isLocalDate, type LocalDate, type YearMonth } from "./calendar.js";

/** The fixed, closed list of categories (D-07). API codes in English; the interface shows them in Spanish. */
export const CATEGORIES = ["MEALS_ALLOWANCE", "TRAVEL", "OFFICE_SUPPLIES", "CLIENT_MEALS", "OTHER"] as const;
export type Category = (typeof CATEGORIES)[number];

/** Largest amount: the limit of the 32-bit integer column, a technical bound, not a business cap (D-71). */
export const AMOUNT_CENTS_MAX = 2_147_483_647;
export const CONCEPT_MAX_LENGTH = 200;
/** A date older than this many days before today is refused (D-09). */
export const MAX_DATE_AGE_DAYS = 90;

export type ExpenseStatus = "PENDING" | "APPROVED" | "REJECTED";

/** What the person sends for an expense, once the API has checked the JSON type of each field. */
export interface ExpenseInput {
  date: string;
  amountCents: number;
  category: string;
  concept: string;
}

/** The data of an expense after its rules: a real day, a valid amount and category, a trimmed concept. */
export interface ExpenseData {
  date: LocalDate;
  amountCents: number;
  category: Category;
  concept: string;
}

/** One broken rule, per field (D-71). */
export type ExpenseViolation =
  | { field: "date"; code: "INVALID" | "DATE_IN_FUTURE" | "DATE_TOO_OLD" }
  | { field: "amountCents"; code: "INVALID" | "AMOUNT_NOT_POSITIVE" }
  | { field: "category"; code: "UNKNOWN_CATEGORY" }
  | { field: "concept"; code: "REQUIRED" | "CONCEPT_LENGTH" };

export type ExpenseDataCheck = { ok: true; value: ExpenseData } | { ok: false; violations: ExpenseViolation[] };

const isCategory = (value: string): value is Category => (CATEGORIES as readonly string[]).includes(value);

function checkDate(date: string, today: LocalDate): ExpenseViolation | null {
  if (!isLocalDate(date)) return { field: "date", code: "INVALID" };
  if (date > today) return { field: "date", code: "DATE_IN_FUTURE" };
  if (date < addDays(today, -MAX_DATE_AGE_DAYS)) return { field: "date", code: "DATE_TOO_OLD" };
  return null;
}

function checkAmount(amountCents: number): ExpenseViolation | null {
  if (!Number.isInteger(amountCents) || amountCents > AMOUNT_CENTS_MAX) return { field: "amountCents", code: "INVALID" };
  if (amountCents <= 0) return { field: "amountCents", code: "AMOUNT_NOT_POSITIVE" };
  return null;
}

function checkConcept(concept: string): ExpenseViolation | null {
  if (concept.length === 0) return { field: "concept", code: "REQUIRED" };
  if (concept.length > CONCEPT_MAX_LENGTH) return { field: "concept", code: "CONCEPT_LENGTH" };
  return null;
}

/**
 * Rules of an expense's data (D-06 to D-09, D-71), all fields at once so every
 * error is reported in one go, in the order date, amountCents, category,
 * concept. "today" is the current day in the installation's time zone (D-29);
 * exactly 90 days old is accepted. The concept is trimmed before its rules.
 */
export function checkExpenseData(data: ExpenseInput, today: LocalDate): ExpenseDataCheck {
  const concept = data.concept.trim();
  const violations = [
    checkDate(data.date, today),
    checkAmount(data.amountCents),
    isCategory(data.category) ? null : ({ field: "category", code: "UNKNOWN_CATEGORY" } as const),
    checkConcept(concept),
  ].filter((v): v is ExpenseViolation => v !== null);

  if (violations.length > 0) return { ok: false, violations };
  return { ok: true, value: { date: data.date, amountCents: data.amountCents, category: data.category as Category, concept } };
}

/** A valid expense ready to store: its author, its period and the instant it was recorded. */
export interface NewExpense extends ExpenseData {
  authorId: string;
  period: YearMonth;
  createdAt: Date;
}

/** A stored expense, with the name of its author. */
export interface Expense extends ExpenseData {
  id: string;
  period: YearMonth;
  status: ExpenseStatus;
  author: { id: string; name: string };
  createdAt: Date;
}

export type ExpenseEventType = "CREATED" | "APPROVED" | "REJECTED" | "REVERTED";

/** One entry of an expense's history (D-16, D-33): who did what, when, and why. */
export interface ExpenseEvent {
  type: ExpenseEventType;
  actor: { id: string; name: string };
  at: Date;
  /** Only REJECTED and REVERTED carry a reason. */
  reason: string | null;
}

/** An expense with its whole history. */
export interface ExpenseDetail extends Expense {
  /** The instant of its last edit or decision; on record, its createdAt (D-89). The version a manager reviews (D-36). */
  updatedAt: Date;
  /** In chronological order (D-33). */
  history: ExpenseEvent[];
}

/** Which expenses to list (D-41: no pagination). */
export interface ExpenseListFilter {
  /**
   * The author whose expenses to list. Absent: the whole team (D-96), which
   * only the list service asks for, after checking the role (D-97).
   */
  authorId?: string | undefined;
  /** Absent only to list every PENDING expense, of any period. */
  period?: YearMonth | undefined;
  status?: ExpenseStatus | undefined;
}

/** Port: the stored expenses and their history (D-33). Implemented in infrastructure. */
export interface ExpenseRepository {
  /**
   * In one transaction: creates the expense as PENDING and its CREATED event,
   * with the author as actor and createdAt as its instant, so the stored
   * status always matches the last event (D-73).
   */
  create(input: NewExpense): Promise<Expense>;
  /** The expenses of the filter, newest date first and, on the same date, last created first (D-79). */
  list(filter: ExpenseListFilter): Promise<Expense[]>;
  /** How many PENDING expenses, of any period, have an author other than authorId (D-20, D-99). */
  countPendingExcept(authorId: string): Promise<number>;
  /** The expense with its history in chronological order, or null if it does not exist. */
  findDetail(id: string): Promise<ExpenseDetail | null>;
  /**
   * Replaces the data, period and updatedAt of the expense only if it is
   * still PENDING, in one atomic write (D-36, D-83). Its id, author,
   * createdAt, status and history never change (D-16).
   */
  update(id: string, change: ExpenseChange): Promise<ConditionalWrite<Expense>>;
  /** Deletes the expense and its whole history only if it is still PENDING, in one atomic write (D-34, D-36, D-83). */
  delete(id: string): Promise<ConditionalWrite<void>>;
  /**
   * In one transaction, only if the expense is still PENDING and its updatedAt
   * is still seenUpdatedAt: sets its status and updatedAt and adds the event
   * (D-33, D-36, D-91). Returns the expense with its history.
   */
  decide(id: string, decision: ExpenseDecision): Promise<DecisionWrite>;
}

/** A manager's decision on an expense (D-91). */
export interface ExpenseDecision {
  type: "APPROVED" | "REJECTED";
  actorId: string;
  /** The instant of the decision: the event's at and the expense's new updatedAt. */
  at: Date;
  /** Trimmed; only REJECTED carries one. */
  reason: string | null;
  /** The version the manager reviewed (D-36). */
  seenUpdatedAt: Date;
}

/**
 * The outcome of a decision write (D-91): the conditional write of D-83, plus
 * changed: the expense is still PENDING but no longer the version reviewed.
 */
export type DecisionWrite = ConditionalWrite<ExpenseDetail> | { kind: "changed" };

/** The new data of an edited expense, with its recalculated period and the instant of the edit. */
export interface ExpenseChange extends ExpenseData {
  period: YearMonth;
  updatedAt: Date;
}

/**
 * The outcome of a write that only happens on a PENDING expense (D-83): done,
 * or why not. gone: the expense no longer exists; not-pending: it exists but
 * another change got there first.
 */
export type ConditionalWrite<T> = { kind: "done"; value: T } | { kind: "gone" } | { kind: "not-pending" };

/** D-21: the author sees their own expense; a manager sees anyone's. */
export function canSeeExpense(expense: Pick<Expense, "author">, viewer: { id: string; role: Role }): boolean {
  return expense.author.id === viewer.id || viewer.role === "MANAGER";
}

export type CorrectionCheck = "allowed" | "not-found" | "not-author" | "not-pending";

/**
 * D-13, D-37, D-82: who may edit or delete an expense, and in which state.
 * Someone who may not see it gets not-found (its existence is never
 * revealed); a manager who sees it but did not record it gets not-author;
 * only a PENDING expense may change.
 */
export function checkCorrection(
  expense: Pick<Expense, "author" | "status">,
  actor: { id: string; role: Role },
): CorrectionCheck {
  if (!canSeeExpense(expense, actor)) return "not-found";
  if (expense.author.id !== actor.id) return "not-author";
  if (expense.status !== "PENDING") return "not-pending";
  return "allowed";
}

/** RF-07: the longest reason of a rejection, after trimming. */
export const REASON_MAX_LENGTH = 500;

export type DecisionCheck = "allowed" | "forbidden" | "own-expense" | "not-pending" | "changed";

/**
 * D-12, D-20, D-36, D-89: who may approve or reject an expense, in which state
 * and on which version. Only a manager decides, never on their own expense,
 * only on a PENDING one, and only on the version they reviewed
 * (seenUpdatedAt, compared to the millisecond). In that order.
 */
export function checkDecision(
  expense: Pick<ExpenseDetail, "author" | "status" | "updatedAt">,
  actor: { id: string; role: Role },
  seenUpdatedAt: Date,
): DecisionCheck {
  if (actor.role !== "MANAGER") return "forbidden";
  if (expense.author.id === actor.id) return "own-expense";
  if (expense.status !== "PENDING") return "not-pending";
  if (expense.updatedAt.getTime() !== seenUpdatedAt.getTime()) return "changed";
  return "allowed";
}

export type ReasonCheck = { ok: true; value: string } | { ok: false; code: "REQUIRED" | "REASON_LENGTH" };

/** RF-07: the reason, trimmed, from 1 to 500 characters (the same pattern as the concept, D-71). */
export function checkReason(reason: string): ReasonCheck {
  const value = reason.trim();
  if (value.length === 0) return { ok: false, code: "REQUIRED" };
  if (value.length > REASON_MAX_LENGTH) return { ok: false, code: "REASON_LENGTH" };
  return { ok: true, value };
}
