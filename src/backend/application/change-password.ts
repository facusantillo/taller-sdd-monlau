import {
  type AccountRepository,
  checkNewPassword,
  type NewPasswordViolation,
  type PasswordHasher,
} from "../domain/accounts.js";
import type { FailureLimiter } from "../domain/failure-limiter.js";

export interface ChangePasswordInput {
  /** The person who owns the session. */
  userId: string;
  /** Hash of the session the change comes from: the only one that stays open (D-30). */
  tokenHash: string;
  currentPassword: string;
  newPassword: string;
}

export type ChangePasswordResult =
  | { kind: "ok" }
  | { kind: "invalid-new-password"; reason: NewPasswordViolation }
  | { kind: "invalid-current-password" }
  | { kind: "throttled"; retryAfterSeconds: number };

export type ChangePassword = (input: ChangePasswordInput) => Promise<ChangePasswordResult>;

export interface ChangePasswordDependencies {
  accounts: AccountRepository;
  hasher: PasswordHasher;
  /** Wrong current passwords per account (PASSWORD_CHANGE_LIMITS), separate from the login limit (D-68). */
  limiter: FailureLimiter;
}

/**
 * Changes the password of the person who owns the session (RF-19, D-27, D-30).
 * Order (D-66): policy, limit, current password, then store. A policy error
 * neither counts as a failure nor computes any hash.
 */
export function createChangePassword({ accounts, hasher, limiter }: ChangePasswordDependencies): ChangePassword {
  return async ({ userId, tokenHash, currentPassword, newPassword }) => {
    const violation = checkNewPassword(currentPassword, newPassword);
    if (violation) return { kind: "invalid-new-password", reason: violation };

    const limit = limiter.check(userId);
    if (limit.blocked) return { kind: "throttled", retryAfterSeconds: limit.retryAfterSeconds };

    // The session was just validated, so the account exists and is active.
    const account = await accounts.findById(userId);
    if (!account) throw new Error(`La cuenta ${userId} de una sesión válida no existe`);

    if (!(await hasher.verify(currentPassword, account.passwordHash))) {
      limiter.recordFailure(userId);
      return { kind: "invalid-current-password" };
    }

    limiter.recordSuccess(userId);
    const passwordHash = await hasher.hash(newPassword);
    await accounts.changePassword({ userId, passwordHash, keepTokenHash: tokenHash });
    return { kind: "ok" };
  };
}
