import type { Clock } from "../../domain/clock.js";

/** The real clock: the only place that reads the system time (D-62). */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
