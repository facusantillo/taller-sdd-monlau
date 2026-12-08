import { type AccountRepository, type Profile, toProfile } from "../domain/accounts.js";
import type { Clock } from "../domain/clock.js";
import { isSessionExpired, type SessionRepository, type SessionTokens } from "../domain/sessions.js";

export type AuthenticateResult = { kind: "ok"; profile: Profile; tokenHash: string } | { kind: "unauthenticated" };

export type Authenticate = (token: string) => Promise<AuthenticateResult>;

export interface AuthenticateDependencies {
  accounts: AccountRepository;
  sessions: SessionRepository;
  tokens: SessionTokens;
  clock: Clock;
}

/**
 * From the cookie value to the person (D-58). A session unused for more than
 * 30 days is deleted and treated as if it did not exist; a valid one counts as
 * used now, so its 30 days start again.
 */
export function createAuthenticate({ accounts, sessions, tokens, clock }: AuthenticateDependencies): Authenticate {
  return async (token) => {
    const tokenHash = tokens.hash(token);
    const session = await sessions.findByTokenHash(tokenHash);
    if (!session) return { kind: "unauthenticated" };

    const now = clock.now();
    if (isSessionExpired(session.lastSeenAt, now)) {
      await sessions.delete(tokenHash);
      return { kind: "unauthenticated" };
    }

    // A deactivated account cannot be inside the application (D-23).
    const account = await accounts.findById(session.userId);
    if (!account || !account.active) return { kind: "unauthenticated" };

    await sessions.touch(tokenHash, now);
    return { kind: "ok", profile: toProfile(account), tokenHash };
  };
}
