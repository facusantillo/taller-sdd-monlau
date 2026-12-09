import type { Express } from "express";
import { type Mock, vi } from "vitest";
import type { CheckHealth } from "../../application/check-health.js";
import type { Authenticate } from "../../application/authenticate.js";
import type { ChangePassword } from "../../application/change-password.js";
import type { Login } from "../../application/login.js";
import type { Logout } from "../../application/logout.js";
import type { CountPendingForReview } from "../../application/count-pending-for-review.js";
import type { DecideExpense } from "../../application/decide-expense.js";
import type { DeleteExpense } from "../../application/delete-expense.js";
import type { GetExpense } from "../../application/get-expense.js";
import type { ListExpenses } from "../../application/list-expenses.js";
import type { RegisterExpense } from "../../application/register-expense.js";
import type { UpdateExpense } from "../../application/update-expense.js";
import { type AppDependencies, createApp } from "../../api/app.js";
import type { Logger } from "../../api/logger.js";

type LogFn = (...args: unknown[]) => void;

/** A logger that records calls, so tests can check what reached the server log. */
export function spyLogger(): { error: Mock<LogFn>; info: Mock<LogFn> } & Logger {
  return { error: vi.fn<LogFn>(), info: vi.fn<LogFn>() };
}

export const healthy: CheckHealth = async () => ({ status: "ok" });
export const unavailable: CheckHealth = async () => ({ status: "unavailable" });

/** Text that must never appear in a response: internal details of the server. */
export const INTERNAL_DETAILS = [/postgres/i, /ECONNREFUSED/, /5432/, /stack/i, /\bat\s+\S+\s+\(/];

/** A service the test does not expect to reach: if it is reached, the request fails with 500. */
function unreachable(name: string) {
  return async (): Promise<never> => {
    throw new Error(`${name} no debía llamarse en este test`);
  };
}

export const unreachableLogin: Login = unreachable("login");
export const unreachableAuthenticate: Authenticate = unreachable("authenticate");
export const unreachableLogout: Logout = unreachable("logout");
export const unreachableChangePassword: ChangePassword = unreachable("changePassword");
export const unreachableRegisterExpense: RegisterExpense = unreachable("registerExpense");
export const unreachableListExpenses: ListExpenses = unreachable("listExpenses");
export const unreachableGetExpense: GetExpense = unreachable("getExpense");
export const unreachableUpdateExpense: UpdateExpense = unreachable("updateExpense");
export const unreachableDeleteExpense: DeleteExpense = unreachable("deleteExpense");
export const unreachableDecideExpense: DecideExpense = unreachable("decideExpense");
export const unreachableCountPendingForReview: CountPendingForReview = unreachable("countPendingForReview");

/**
 * createApp with harmless defaults: a healthy service, a spy logger and
 * account services that must not be reached. Each test overrides what it uses.
 */
export function testApp(deps: Partial<AppDependencies> = {}): Express {
  return createApp({
    checkHealth: healthy,
    logger: spyLogger(),
    login: unreachableLogin,
    authenticate: unreachableAuthenticate,
    logout: unreachableLogout,
    changePassword: unreachableChangePassword,
    registerExpense: unreachableRegisterExpense,
    listExpenses: unreachableListExpenses,
    getExpense: unreachableGetExpense,
    updateExpense: unreachableUpdateExpense,
    deleteExpense: unreachableDeleteExpense,
    decideExpense: unreachableDecideExpense,
    countPendingForReview: unreachableCountPendingForReview,
    ...deps,
  });
}
