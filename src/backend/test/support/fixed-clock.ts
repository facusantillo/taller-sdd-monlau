import type { Clock } from "../../domain/clock.js";

/** A clock that stays where the test puts it (rule 6.5): no test reads the real time. */
export class FixedClock implements Clock {
  private current: Date;

  constructor(iso: string) {
    this.current = new Date(iso);
  }

  now(): Date {
    return new Date(this.current);
  }

  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }

  set(iso: string): void {
    this.current = new Date(iso);
  }
}

export const MINUTE = 60 * 1000;
export const DAY = 24 * 60 * MINUTE;
