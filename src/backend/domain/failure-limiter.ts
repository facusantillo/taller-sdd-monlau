import type { Clock } from "./clock.js";

export interface ThrottleLimits {
  /** Failures within the window that trigger the block. */
  threshold: number;
  /** The window starts at the first failure counted. */
  windowMs: number;
  /** How long the block lasts, from the failure that triggered it. */
  blockMs: number;
}

export type ThrottleCheck = { blocked: false } | { blocked: true; retryAfterSeconds: number };

interface Entry {
  count: number;
  windowStart: number;
  blockedUntil?: number;
}

/** Every this many calls, the whole map is swept of expired entries. */
const SWEEP_EVERY = 100;

/**
 * Counts failures per key and blocks a key that reaches the threshold within
 * the window (D-68). Pure domain logic with the clock injected; the state
 * lives in the memory of the process and is lost on restart (D-59). The login
 * limit and the password change limit are built on it.
 */
export class FailureLimiter {
  private readonly entries = new Map<string, Entry>();
  private calls = 0;

  constructor(
    private readonly clock: Clock,
    private readonly limits: ThrottleLimits,
  ) {}

  /** Whether this key is blocked now, and for how long. */
  check(key: string): ThrottleCheck {
    const remaining = this.remainingMs(key);
    return remaining > 0 ? { blocked: true, retryAfterSeconds: Math.ceil(remaining / 1000) } : { blocked: false };
  }

  /** Milliseconds left of the block of this key (0 if none). */
  remainingMs(key: string): number {
    const now = this.tick();
    const entry = this.entries.get(key);
    if (!entry) return 0;
    if (this.isExpired(entry, now)) {
      this.entries.delete(key);
      return 0;
    }
    return entry.blockedUntil !== undefined ? entry.blockedUntil - now : 0;
  }

  /** While a key is blocked, its failures neither count nor extend the block. */
  recordFailure(key: string): void {
    const now = this.tick();
    let entry = this.entries.get(key);
    if (!entry || this.isExpired(entry, now)) {
      entry = { count: 0, windowStart: now };
      this.entries.set(key, entry);
    }
    if (entry.blockedUntil !== undefined) return;
    entry.count += 1;
    if (entry.count >= this.limits.threshold) entry.blockedUntil = now + this.limits.blockMs;
  }

  recordSuccess(key: string): void {
    this.tick();
    this.entries.delete(key);
  }

  /** Number of keys tracked, for the tests. */
  size(): number {
    return this.entries.size;
  }

  private tick(): number {
    const now = this.clock.now().getTime();
    this.calls += 1;
    if (this.calls % SWEEP_EVERY === 0) {
      for (const [key, entry] of this.entries) if (this.isExpired(entry, now)) this.entries.delete(key);
    }
    return now;
  }

  /** A block that has ended, or a window without block that has passed, no longer counts. */
  private isExpired(entry: Entry, now: number): boolean {
    if (entry.blockedUntil !== undefined) return now >= entry.blockedUntil;
    return now - entry.windowStart >= this.limits.windowMs;
  }
}
