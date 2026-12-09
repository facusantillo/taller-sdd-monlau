import { createAuthenticate } from "../../application/authenticate.js";
import { createChangePassword } from "../../application/change-password.js";
import { createCountPendingForReview } from "../../application/count-pending-for-review.js";
import { createDecideExpense } from "../../application/decide-expense.js";
import { createDeleteExpense } from "../../application/delete-expense.js";
import { createGetExpense } from "../../application/get-expense.js";
import { createListExpenses } from "../../application/list-expenses.js";
import { createLogin } from "../../application/login.js";
import { createLogout } from "../../application/logout.js";
import { createRegisterExpense } from "../../application/register-expense.js";
import { createUpdateExpense } from "../../application/update-expense.js";
import { type Account, PASSWORD_CHANGE_LIMITS } from "../../domain/accounts.js";
import { FailureLimiter } from "../../domain/failure-limiter.js";
import { LoginThrottle } from "../../domain/login-throttle.js";
import { ScryptPasswordHasher, TEST_SCRYPT_PARAMS } from "../../infrastructure/security/scrypt-password-hasher.js";
import { RandomSessionTokens } from "../../infrastructure/security/session-tokens.js";
import { FixedClock } from "../support/fixed-clock.js";
import {
  InMemoryAccountRepository,
  InMemoryExpenseRepository,
  InMemoryPeriodRepository,
  InMemorySessionRepository,
  InMemoryStore,
} from "../support/in-memory-repositories.js";
import { testApp } from "./support.js";

/**
 * The real account services over in-memory repositories, a fixed clock and the
 * real session tokens, for the endpoint tests of the routes that need a session.
 */
export async function authHarness() {
  const store = new InMemoryStore();
  const clock = new FixedClock("2026-12-08T10:00:00Z");
  const hasher = new ScryptPasswordHasher(TEST_SCRYPT_PARAMS);
  const tokens = new RandomSessionTokens();
  const throttle = new LoginThrottle(clock);
  const accounts = new InMemoryAccountRepository(store);
  const sessions = new InMemorySessionRepository(store);

  const login = createLogin({
    accounts,
    sessions,
    tokens,
    hasher,
    throttle,
    clock,
    dummyHash: await hasher.hash("contraseña-ficticia"),
  });

  const authenticate = createAuthenticate({ accounts, sessions, tokens, clock });
  const logout = createLogout({ sessions });
  const changePassword = createChangePassword({
    accounts,
    hasher,
    limiter: new FailureLimiter(clock, PASSWORD_CHANGE_LIMITS),
  });
  const expenses = new InMemoryExpenseRepository(store);
  const periods = new InMemoryPeriodRepository(store);
  const registerExpense = createRegisterExpense({ expenses, periods, clock, timeZone: "Europe/Madrid" });
  const listExpenses = createListExpenses({ expenses });
  const getExpense = createGetExpense({ expenses });
  const updateExpense = createUpdateExpense({ expenses, periods, clock, timeZone: "Europe/Madrid" });
  const deleteExpense = createDeleteExpense({ expenses });
  const decideExpense = createDecideExpense({ expenses, clock });
  const countPendingForReview = createCountPendingForReview({ expenses });

  return {
    store,
    clock,
    tokens,
    authenticate,
    app: () => testApp({
        login,
        authenticate,
        logout,
        changePassword,
        registerExpense,
        listExpenses,
        getExpense,
        updateExpense,
        deleteExpense,
        decideExpense,
        countPendingForReview,
      }),
    async addAccount(email: string, password: string, extra: Partial<Account> = {}): Promise<Account> {
      return store.addAccount({ email, passwordHash: await hasher.hash(password), ...extra });
    },
  };
}

/** The value of the session cookie in a response, if it set one. */
export function sessionCookie(setCookie: string[] | string | undefined): string | undefined {
  const headers = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const header = headers.find((h) => h.startsWith("session="));
  return header?.split(";")[0]?.slice("session=".length);
}
