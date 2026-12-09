// Composition root: reads the configuration, wires the real pieces and listens.
// Together with setup.ts, it is the only production code outside the four
// layers, so it may import from all of them.

import type { AddressInfo } from "node:net";
import { createAuthenticate } from "./application/authenticate.js";
import { createChangePassword } from "./application/change-password.js";
import { createCheckHealth } from "./application/check-health.js";
import { createCountPendingForReview } from "./application/count-pending-for-review.js";
import { createDecideExpense } from "./application/decide-expense.js";
import { createDeleteExpense } from "./application/delete-expense.js";
import { createLogin } from "./application/login.js";
import { createLogout } from "./application/logout.js";
import { createGetExpense } from "./application/get-expense.js";
import { createListExpenses } from "./application/list-expenses.js";
import { createRegisterExpense } from "./application/register-expense.js";
import { createUpdateExpense } from "./application/update-expense.js";
import { createApp } from "./api/app.js";
import { PASSWORD_CHANGE_LIMITS } from "./domain/accounts.js";
import { FailureLimiter } from "./domain/failure-limiter.js";
import { LoginThrottle } from "./domain/login-throttle.js";
import { SystemClock } from "./infrastructure/clock/system-clock.js";
import { loadConfig, loadOrReport } from "./infrastructure/config/load-config.js";
import { PrismaAccountRepository } from "./infrastructure/prisma/account-repository.js";
import { PrismaExpenseRepository } from "./infrastructure/prisma/expense-repository.js";
import { createPrismaClient, PrismaDatabaseHealthProbe } from "./infrastructure/prisma/index.js";
import { PrismaPeriodRepository } from "./infrastructure/prisma/period-repository.js";
import { PrismaSessionRepository } from "./infrastructure/prisma/session-repository.js";
import { ScryptPasswordHasher } from "./infrastructure/security/scrypt-password-hasher.js";
import { RandomSessionTokens } from "./infrastructure/security/session-tokens.js";

// Names the failing variables, never their values.
const config = loadOrReport(() => loadConfig(process.env));
if (!config) {
  process.exitCode = 1;
} else {
  // Prisma connects lazily: nothing touches the database until a request needs it.
  const prisma = createPrismaClient(config.databaseUrl);
  const clock = new SystemClock();
  const hasher = new ScryptPasswordHasher();
  const tokens = new RandomSessionTokens();
  const accounts = new PrismaAccountRepository(prisma);
  const sessions = new PrismaSessionRepository(prisma);
  const expenses = new PrismaExpenseRepository(prisma);
  const periods = new PrismaPeriodRepository(prisma);

  const app = createApp({
    checkHealth: createCheckHealth(new PrismaDatabaseHealthProbe(prisma)),
    login: createLogin({
      accounts,
      sessions,
      tokens,
      hasher,
      // In the memory of this process: lost on restart (D-59).
      throttle: new LoginThrottle(clock),
      clock,
      // Same parameters as real hashes, so an unknown e-mail costs the same (D-56).
      dummyHash: await hasher.hash(tokens.generate().token),
    }),
    authenticate: createAuthenticate({ accounts, sessions, tokens, clock }),
    logout: createLogout({ sessions }),
    changePassword: createChangePassword({
      accounts,
      hasher,
      // Its own limit, in the memory of this process like the login one (D-68).
      limiter: new FailureLimiter(clock, PASSWORD_CHANGE_LIMITS),
    }),
    registerExpense: createRegisterExpense({
      expenses,
      periods,
      clock,
      // "Today" and the month edges in the installation's time zone (D-29).
      timeZone: config.timezone,
    }),
    listExpenses: createListExpenses({ expenses }),
    getExpense: createGetExpense({ expenses }),
    // The same periods, clock and time zone as the record: an edit counts from its own day (D-11).
    updateExpense: createUpdateExpense({ expenses, periods, clock, timeZone: config.timezone }),
    deleteExpense: createDeleteExpense({ expenses }),
    // The instant of a decision is the event and the new version of the expense (D-91, D-92).
    decideExpense: createDecideExpense({ expenses, clock }),
    countPendingForReview: createCountPendingForReview({ expenses }),
    logger: console,
    webDistDir: config.webDistDir,
  });
  const server = app.listen(config.port, () => {
    const { port } = server.address() as AddressInfo;
    console.log(`Servidor escuchando en el puerto ${port} (zona horaria ${config.timezone})`);
  });
}
