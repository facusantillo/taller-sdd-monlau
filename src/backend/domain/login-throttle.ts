import type { Clock } from "./clock.js";

export interface ThrottleLimits {
  /** Failures within the window that trigger the block. */
  threshold: number;
  /** The window starts at the first failure counted. */
  windowMs: number;
  /** How long the block lasts, from the failure that triggered it. */
  blockMs: number;
}

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/** Decided by the person (D-59, RK-09). */
export const EMAIL_LIMITS: ThrottleLimits = { threshold: 5, windowMs: FIFTEEN_MINUTES, blockMs: FIFTEEN_MINUTES };
export const IP_LIMITS: ThrottleLimits = { threshold: 20, windowMs: FIFTEEN_MINUTES, blockMs: FIFTEEN_MINUTES };

export type ThrottleCheck = { blocked: false } | { blocked: true; retryAfterSeconds: number };

interface Entry {
  count: number;
  windowStart: number;
  blockedUntil?: number;
}

/** Every this many calls, the whole map is swept of expired entries. */
const SWEEP_EVERY = 100;

/**
 * Limit on failed logins per normalized e-mail and per IP (D-59). Pure domain
 * logic with the clock injected; the state lives in the memory of the process
 * and is lost on restart (accepted by the person). It counts the same whether
 * the e-mail belongs to an account or not, so it reveals nothing.
 */
export class LoginThrottle {
  private readonly emails = new Map<string, Entry>();
  private readonly ips = new Map<string, Entry>();
  private calls = 0;

  constructor(
    private readonly clock: Clock,
    private readonly limits: { email: ThrottleLimits; ip: ThrottleLimits } = { email: EMAIL_LIMITS, ip: IP_LIMITS },
  ) {}

  /** Whether a login with this e-mail from this IP must be refused now, and for how long. */
  check(email: string, ip: string): ThrottleCheck {
    const now = this.tick();
    const remaining = Math.max(
      this.remainingBlock(this.emails, email, this.limits.email, now),
      this.remainingBlock(this.ips, ip, this.limits.ip, now),
    );
    return remaining > 0 ? { blocked: true, retryAfterSeconds: Math.ceil(remaining / 1000) } : { blocked: false };
  }

  recordFailure(email: string, ip: string): void {
    const now = this.tick();
    this.addFailure(this.emails, email, this.limits.email, now);
    this.addFailure(this.ips, ip, this.limits.ip, now);
  }

  /** A correct login clears the e-mail, never the IP: it must not give more tries to whoever probes many e-mails. */
  recordSuccess(email: string): void {
    this.tick();
    this.emails.delete(email);
  }

  /** Number of e-mails and IPs tracked, for the tests. */
  size(): number {
    return this.emails.size + this.ips.size;
  }

  private tick(): number {
    const now = this.clock.now().getTime();
    this.calls += 1;
    if (this.calls % SWEEP_EVERY === 0) {
      this.sweep(this.emails, this.limits.email, now);
      this.sweep(this.ips, this.limits.ip, now);
    }
    return now;
  }

  /** Milliseconds left of a block (0 if none). Drops the entry when it has expired. */
  private remainingBlock(map: Map<string, Entry>, key: string, limits: ThrottleLimits, now: number): number {
    const entry = map.get(key);
    if (!entry) return 0;
    if (isExpired(entry, limits, now)) {
      map.delete(key);
      return 0;
    }
    return entry.blockedUntil !== undefined ? entry.blockedUntil - now : 0;
  }

  private addFailure(map: Map<string, Entry>, key: string, limits: ThrottleLimits, now: number): void {
    let entry = map.get(key);
    if (!entry || isExpired(entry, limits, now)) {
      entry = { count: 0, windowStart: now };
      map.set(key, entry);
    }
    if (entry.blockedUntil !== undefined) return;
    entry.count += 1;
    if (entry.count >= limits.threshold) entry.blockedUntil = now + limits.blockMs;
  }

  private sweep(map: Map<string, Entry>, limits: ThrottleLimits, now: number): void {
    for (const [key, entry] of map) if (isExpired(entry, limits, now)) map.delete(key);
  }
}

/** A block that has ended, or a window without block that has passed, no longer counts. */
function isExpired(entry: Entry, limits: ThrottleLimits, now: number): boolean {
  if (entry.blockedUntil !== undefined) return now >= entry.blockedUntil;
  return now - entry.windowStart >= limits.windowMs;
}
