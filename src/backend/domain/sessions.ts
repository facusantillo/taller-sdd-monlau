/** A session expires after 30 days without use (D-30). */
export const SESSION_IDLE_LIMIT_MS = 30 * 24 * 60 * 60 * 1000;

/** A server-side session as stored: only the hash of the cookie value (D-58). */
export interface SessionRecord {
  tokenHash: string;
  userId: string;
  createdAt: Date;
  lastSeenAt: Date;
}

/** Port: stores sessions. Implemented in infrastructure. */
export interface SessionRepository {
  create(record: SessionRecord): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  touch(tokenHash: string, at: Date): Promise<void>;
  delete(tokenHash: string): Promise<void>;
}

/** Port: random session identifiers and their hash. Implemented in infrastructure. */
export interface SessionTokens {
  /** A new random identifier for the cookie and the hash to store. */
  generate(): { token: string; tokenHash: string };
  hash(token: string): string;
}

/** Whether more than 30 days have passed since the session was last used. */
export function isSessionExpired(lastSeenAt: Date, now: Date): boolean {
  return now.getTime() - lastSeenAt.getTime() > SESSION_IDLE_LIMIT_MS;
}
