import type { Clock } from "./clock.js";
import { FailureLimiter, type ThrottleCheck, type ThrottleLimits } from "./failure-limiter.js";

export type { ThrottleCheck, ThrottleLimits } from "./failure-limiter.js";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/** Decided by the person (D-59, RK-09). */
export const EMAIL_LIMITS: ThrottleLimits = { threshold: 5, windowMs: FIFTEEN_MINUTES, blockMs: FIFTEEN_MINUTES };
export const IP_LIMITS: ThrottleLimits = { threshold: 20, windowMs: FIFTEEN_MINUTES, blockMs: FIFTEEN_MINUTES };

/**
 * Limit on failed logins per normalized e-mail and per IP (D-59), made of two
 * FailureLimiter (D-68). It counts the same whether the e-mail belongs to an
 * account or not, so it reveals nothing.
 */
export class LoginThrottle {
  private readonly emails: FailureLimiter;
  private readonly ips: FailureLimiter;

  constructor(clock: Clock, limits: { email: ThrottleLimits; ip: ThrottleLimits } = { email: EMAIL_LIMITS, ip: IP_LIMITS }) {
    this.emails = new FailureLimiter(clock, limits.email);
    this.ips = new FailureLimiter(clock, limits.ip);
  }

  /** Whether a login with this e-mail from this IP must be refused now, and for how long (the longer of the two). */
  check(email: string, ip: string): ThrottleCheck {
    const remaining = Math.max(this.emails.remainingMs(email), this.ips.remainingMs(ip));
    return remaining > 0 ? { blocked: true, retryAfterSeconds: Math.ceil(remaining / 1000) } : { blocked: false };
  }

  recordFailure(email: string, ip: string): void {
    this.emails.recordFailure(email);
    this.ips.recordFailure(ip);
  }

  /** A correct login clears the e-mail, never the IP: it must not give more tries to whoever probes many e-mails. */
  recordSuccess(email: string): void {
    this.emails.recordSuccess(email);
  }

  /** Number of e-mails and IPs tracked, for the tests. */
  size(): number {
    return this.emails.size() + this.ips.size();
  }
}
