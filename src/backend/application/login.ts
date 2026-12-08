import { type AccountRepository, normalizeEmail, type PasswordHasher, type Profile, toProfile } from "../domain/accounts.js";
import type { Clock } from "../domain/clock.js";
import type { LoginThrottle } from "../domain/login-throttle.js";
import type { SessionRepository, SessionTokens } from "../domain/sessions.js";

export interface LoginInput {
  email: string;
  password: string;
  /** Origin of the request, for the limit per IP (D-59). */
  ip: string;
}

export type LoginResult =
  | { kind: "ok"; token: string; profile: Profile }
  | { kind: "invalid-credentials" }
  | { kind: "throttled"; retryAfterSeconds: number };

export type Login = (input: LoginInput) => Promise<LoginResult>;

export interface LoginDependencies {
  accounts: AccountRepository;
  sessions: SessionRepository;
  tokens: SessionTokens;
  hasher: PasswordHasher;
  throttle: LoginThrottle;
  clock: Clock;
  /**
   * A hash made at startup with the same parameters. An unknown e-mail is
   * verified against it, so the response time does not reveal which e-mails
   * have an account (D-56).
   */
  dummyHash: string;
}

/**
 * Logs in with e-mail and password (RF-18, D-30). A wrong password, an
 * unknown e-mail and a deactivated account get the same answer.
 */
export function createLogin({ accounts, sessions, tokens, hasher, throttle, clock, dummyHash }: LoginDependencies): Login {
  return async ({ email, password, ip }) => {
    const normalized = normalizeEmail(email);
    const limit = throttle.check(normalized, ip);
    if (limit.blocked) return { kind: "throttled", retryAfterSeconds: limit.retryAfterSeconds };

    const account = await accounts.findByEmail(normalized);
    // Always verify first, then look at `active`: the same work in every case.
    const passwordOk = await hasher.verify(password, account?.passwordHash ?? dummyHash);
    if (!account || !passwordOk || !account.active) {
      throttle.recordFailure(normalized, ip);
      return { kind: "invalid-credentials" };
    }

    throttle.recordSuccess(normalized);
    const { token, tokenHash } = tokens.generate();
    const now = clock.now();
    await sessions.create({ tokenHash, userId: account.id, createdAt: now, lastSeenAt: now });
    return { kind: "ok", token, profile: toProfile(account) };
  };
}
