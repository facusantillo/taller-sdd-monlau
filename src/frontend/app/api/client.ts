// The only place that calls the API (D-49). Paths are relative: the interface
// and the API share an origin (D-30), and in development Vite forwards /api.
// Every answer becomes a typed result, so the screens never read HTTP codes
// (D-64). The session travels in an httpOnly cookie the page cannot read.

export type Availability = "available" | "unavailable";

export type Role = "MEMBER" | "MANAGER";

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}

export type ProfileResult = { kind: "ok"; profile: Profile } | { kind: "unauthenticated" } | { kind: "unavailable" };

export type LoginResult =
  | { kind: "ok"; profile: Profile }
  | { kind: "invalid-credentials" }
  | { kind: "throttled"; retryAfterSeconds: number }
  | { kind: "unavailable" };

export type LogoutResult = { kind: "ok" } | { kind: "unauthenticated" } | { kind: "unavailable" };

/** Why the API refused a new password: TOO_SHORT and SAME_AS_CURRENT come from its policy (D-66). */
export type NewPasswordReason = "TOO_SHORT" | "SAME_AS_CURRENT" | "INVALID";

export type ChangePasswordResult =
  | { kind: "ok" }
  | { kind: "invalid-new-password"; reason: NewPasswordReason }
  | { kind: "invalid-current-password" }
  | { kind: "throttled"; retryAfterSeconds: number }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

/** The block of the login limit lasts 15 minutes (D-59): used if Retry-After cannot be read. */
const DEFAULT_RETRY_AFTER_SECONDS = 900;

const JSON_ACCEPT = { Accept: "application/json" };

/** fetch that answers undefined on a network failure instead of throwing. */
async function send(path: string, init: RequestInit): Promise<Response | undefined> {
  try {
    return await fetch(path, init);
  } catch {
    return undefined;
  }
}

/** Asks GET /api/v1/health. Any error answer or network failure means unavailable. */
export async function fetchAvailability(signal?: AbortSignal): Promise<Availability> {
  const res = await send("/api/v1/health", { headers: JSON_ACCEPT, signal: signal ?? null });
  return res?.ok ? "available" : "unavailable";
}

/** GET /api/v1/me: who owns the current session, if anyone. */
export async function getProfile(signal?: AbortSignal): Promise<ProfileResult> {
  const res = await send("/api/v1/me", { method: "GET", headers: JSON_ACCEPT, signal: signal ?? null });
  if (res?.status === 200) return { kind: "ok", profile: (await res.json()) as Profile };
  if (res?.status === 401) return { kind: "unauthenticated" };
  return { kind: "unavailable" };
}

/** The seconds of Retry-After, or the length of a whole block if it cannot be read. */
function retryAfterSeconds(res: Response): number {
  const seconds = Number(res.headers.get("Retry-After"));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_RETRY_AFTER_SECONDS;
}

/** POST /api/v1/session: logs in; the API sets the session cookie. */
export async function login(credentials: { email: string; password: string }): Promise<LoginResult> {
  const res = await send("/api/v1/session", {
    method: "POST",
    headers: { ...JSON_ACCEPT, "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  if (res?.status === 200) return { kind: "ok", profile: (await res.json()) as Profile };
  if (res?.status === 400 || res?.status === 401) return { kind: "invalid-credentials" };
  if (res?.status === 429) return { kind: "throttled", retryAfterSeconds: retryAfterSeconds(res) };
  return { kind: "unavailable" };
}

/** DELETE /api/v1/session: ends the current session; the API clears the cookie. */
export async function logout(): Promise<LogoutResult> {
  const res = await send("/api/v1/session", { method: "DELETE", headers: JSON_ACCEPT });
  if (res?.status === 204) return { kind: "ok" };
  if (res?.status === 401) return { kind: "unauthenticated" };
  return { kind: "unavailable" };
}

/** The code of the newPassword detail of a 400, or INVALID if there is none or the body cannot be read. */
async function newPasswordReason(res: Response): Promise<NewPasswordReason> {
  try {
    const body = (await res.json()) as { error?: { details?: { field?: string; code?: string }[] } };
    const code = body.error?.details?.find((d) => d.field === "newPassword")?.code;
    return code === "TOO_SHORT" || code === "SAME_AS_CURRENT" ? code : "INVALID";
  } catch {
    return "INVALID";
  }
}

/** PUT /api/v1/me/password: changes the password of the person who owns the session (RF-19). */
export async function changePassword(passwords: { currentPassword: string; newPassword: string }): Promise<ChangePasswordResult> {
  const res = await send("/api/v1/me/password", {
    method: "PUT",
    headers: { ...JSON_ACCEPT, "Content-Type": "application/json" },
    body: JSON.stringify(passwords),
  });
  if (res?.status === 204) return { kind: "ok" };
  if (res?.status === 400) return { kind: "invalid-new-password", reason: await newPasswordReason(res) };
  if (res?.status === 401) return { kind: "unauthenticated" };
  if (res?.status === 403) return { kind: "invalid-current-password" };
  if (res?.status === 429) return { kind: "throttled", retryAfterSeconds: retryAfterSeconds(res) };
  return { kind: "unavailable" };
}

/** What the form sends to record an expense: the amount already in cents (D-32). */
export interface ExpenseData {
  date: string;
  amountCents: number;
  category: string;
  concept: string;
}

export type ExpenseStatus = "PENDING" | "APPROVED" | "REJECTED";

/** An expense as the API returns it (D-74). */
export interface Expense extends ExpenseData {
  id: string;
  period: string;
  status: ExpenseStatus;
  author: { id: string; name: string };
  createdAt: string;
}

/** One field the API refused, with its stable code; the screen chooses its own message (D-37). */
export interface ExpenseFieldError {
  field: string;
  code: string;
}

export type RegisterExpenseResult =
  | { kind: "ok"; expense: Expense }
  | { kind: "invalid"; errors: ExpenseFieldError[] }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

/** The field and code of each detail of a 400, or none if the body cannot be read. */
async function fieldErrors(res: Response): Promise<ExpenseFieldError[]> {
  try {
    const body = (await res.json()) as { error?: { details?: { field?: unknown; code?: unknown }[] } };
    return (body.error?.details ?? [])
      .filter((d): d is { field: string; code: string } => typeof d.field === "string" && typeof d.code === "string")
      .map(({ field, code }) => ({ field, code }));
  } catch {
    return [];
  }
}

/**
 * POST /api/v1/expenses: records an expense of the person of the session
 * (RF-01). A 403 cannot happen from the interface (a temporary password never
 * reaches the form), so it is treated as unavailable, as in D-69.
 */
export async function registerExpense(data: ExpenseData): Promise<RegisterExpenseResult> {
  const res = await send("/api/v1/expenses", {
    method: "POST",
    headers: { ...JSON_ACCEPT, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (res?.status === 201) return { kind: "ok", expense: (await res.json()) as Expense };
  if (res?.status === 400) return { kind: "invalid", errors: await fieldErrors(res) };
  if (res?.status === 401) return { kind: "unauthenticated" };
  return { kind: "unavailable" };
}

/** One entry of an expense's history (D-33, D-80). */
export interface ExpenseEvent {
  type: "CREATED" | "APPROVED" | "REJECTED" | "REVERTED";
  actor: { id: string; name: string };
  at: string;
  reason: string | null;
}

/** An expense with its history in chronological order (D-80), and the version it shows (D-94). */
export interface ExpenseDetail extends Expense {
  /** The instant of its last edit or decision: sent back, untouched, to decide (D-36). */
  updatedAt: string;
  history: ExpenseEvent[];
}

export type ListExpensesResult = { kind: "ok"; expenses: Expense[] } | { kind: "unauthenticated" } | { kind: "unavailable" };

export type GetExpenseResult =
  | { kind: "ok"; expense: ExpenseDetail }
  | { kind: "not-found" }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

/** Which list to ask for (D-101): one's own by default, or the team's (scope all), of one person with authorId. */
export interface ListQuery {
  scope?: "all" | undefined;
  period?: string | undefined;
  status?: ExpenseStatus | undefined;
  authorId?: string | undefined;
}

/**
 * GET /api/v1/expenses (RF-10, RF-11): one's own expenses of one period, or
 * every PENDING one, optionally of one status; with scope all, the team's (a
 * manager's list), of one person with authorId. Only the given parameters go
 * in the query, so "Mis gastos" asks for the same URL as before. A 403
 * cannot happen from the interface (only a manager asks for scope all), so it
 * is treated as unavailable, as in D-69.
 */
export async function listExpenses({ scope, period, status, authorId }: ListQuery, signal?: AbortSignal): Promise<ListExpensesResult> {
  const query = new URLSearchParams({
    ...(period && { period }),
    ...(status && { status }),
    ...(scope && { scope }),
    ...(authorId && { authorId }),
  });
  const res = await send(`/api/v1/expenses?${query}`, { method: "GET", headers: JSON_ACCEPT, signal: signal ?? null });
  if (res?.status === 200) return { kind: "ok", expenses: ((await res.json()) as { expenses: Expense[] }).expenses };
  if (res?.status === 401) return { kind: "unauthenticated" };
  return { kind: "unavailable" };
}

export type PendingCountResult = { kind: "ok"; count: number } | { kind: "unauthenticated" } | { kind: "unavailable" };

/**
 * GET /api/v1/expenses/pending-count (RF-11, D-101): how many PENDING expenses
 * of other people wait for the manager. Anything but 200 or 401, or no answer
 * at all, is unavailable.
 */
export async function getPendingCount(signal?: AbortSignal): Promise<PendingCountResult> {
  const res = await send("/api/v1/expenses/pending-count", { method: "GET", headers: JSON_ACCEPT, signal: signal ?? null });
  if (res?.status === 200) return { kind: "ok", count: ((await res.json()) as { count: number }).count };
  if (res?.status === 401) return { kind: "unauthenticated" };
  return { kind: "unavailable" };
}

/** GET /api/v1/expenses/{id}: an expense with its history (RF-09); not-found if it does not exist or is not ours. */
export async function getExpense(id: string, signal?: AbortSignal): Promise<GetExpenseResult> {
  const res = await send(`/api/v1/expenses/${encodeURIComponent(id)}`, {
    method: "GET",
    headers: JSON_ACCEPT,
    signal: signal ?? null,
  });
  if (res?.status === 200) return { kind: "ok", expense: (await res.json()) as ExpenseDetail };
  if (res?.status === 404) return { kind: "not-found" };
  if (res?.status === 401) return { kind: "unauthenticated" };
  return { kind: "unavailable" };
}

export type UpdateExpenseResult =
  | { kind: "ok"; expense: Expense }
  | { kind: "invalid"; errors: ExpenseFieldError[] }
  | { kind: "invalid-state" }
  | { kind: "not-found" }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

export type DeleteExpenseResult =
  | { kind: "ok" }
  | { kind: "invalid-state" }
  | { kind: "not-found" }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

/**
 * PUT /api/v1/expenses/{id}: edits a PENDING expense of the person of the
 * session with its four data (RF-04, D-86). invalid-state: it is no longer
 * PENDING; not-found: it no longer exists. A 403 cannot happen from the
 * interface (it only offers Editar to the author), so it is unavailable, as in D-69.
 */
export async function updateExpense(id: string, data: ExpenseData): Promise<UpdateExpenseResult> {
  const res = await send(`/api/v1/expenses/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { ...JSON_ACCEPT, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (res?.status === 200) return { kind: "ok", expense: (await res.json()) as Expense };
  if (res?.status === 400) return { kind: "invalid", errors: await fieldErrors(res) };
  if (res?.status === 409) return { kind: "invalid-state" };
  if (res?.status === 404) return { kind: "not-found" };
  if (res?.status === 401) return { kind: "unauthenticated" };
  return { kind: "unavailable" };
}

/** DELETE /api/v1/expenses/{id}: deletes a PENDING expense of the person of the session (RF-05, D-86). */
export async function deleteExpense(id: string): Promise<DeleteExpenseResult> {
  const res = await send(`/api/v1/expenses/${encodeURIComponent(id)}`, { method: "DELETE", headers: JSON_ACCEPT });
  if (res?.status === 204) return { kind: "ok" };
  if (res?.status === 409) return { kind: "invalid-state" };
  if (res?.status === 404) return { kind: "not-found" };
  if (res?.status === 401) return { kind: "unauthenticated" };
  return { kind: "unavailable" };
}

export type DecisionResult =
  | { kind: "ok"; expense: ExpenseDetail }
  | { kind: "invalid"; errors: ExpenseFieldError[] }
  | { kind: "invalid-state" }
  | { kind: "changed" }
  | { kind: "not-found" }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

/** The code of an error answer, or none if its body cannot be read. */
async function errorCode(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as { error?: { code?: unknown } };
    return typeof body.error?.code === "string" ? body.error.code : undefined;
  } catch {
    return undefined;
  }
}

/**
 * POST /api/v1/expenses/{id}/approve or /reject (RF-06, RF-07, D-94). A 409
 * is changed if the expense is no longer the version reviewed
 * (EXPENSE_CHANGED), otherwise invalid-state. A 403 cannot happen from the
 * interface (it only offers the decisions to a manager on another person's
 * expense), so it is unavailable, as in D-69 and D-86.
 */
async function decide(id: string, action: "approve" | "reject", body: object): Promise<DecisionResult> {
  const res = await send(`/api/v1/expenses/${encodeURIComponent(id)}/${action}`, {
    method: "POST",
    headers: { ...JSON_ACCEPT, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res?.status === 200) return { kind: "ok", expense: (await res.json()) as ExpenseDetail };
  if (res?.status === 400) return { kind: "invalid", errors: await fieldErrors(res) };
  if (res?.status === 409) return (await errorCode(res)) === "EXPENSE_CHANGED" ? { kind: "changed" } : { kind: "invalid-state" };
  if (res?.status === 404) return { kind: "not-found" };
  if (res?.status === 401) return { kind: "unauthenticated" };
  return { kind: "unavailable" };
}

/** Approves an expense of another person, on the version the detail showed (updatedAt). */
export function approveExpense(id: string, updatedAt: string): Promise<DecisionResult> {
  return decide(id, "approve", { updatedAt });
}

/** Rejects an expense of another person with a reason, on the version the detail showed (updatedAt). */
export function rejectExpense(id: string, { reason, updatedAt }: { reason: string; updatedAt: string }): Promise<DecisionResult> {
  return decide(id, "reject", { reason, updatedAt });
}
