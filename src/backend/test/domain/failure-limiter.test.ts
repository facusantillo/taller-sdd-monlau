import { beforeEach, describe, expect, it } from "vitest";
import { FailureLimiter, type ThrottleLimits } from "../../domain/failure-limiter.js";
import { FixedClock, MINUTE } from "../support/fixed-clock.js";

// One key, one limit (D-68): the common piece behind the login limit and the
// password change limit. These tests use the change limits: 5 failures in 15
// minutes block that key for 15 minutes.

const LIMITS: ThrottleLimits = { threshold: 5, windowMs: 15 * MINUTE, blockMs: 15 * MINUTE };
const KEY = "cuenta-1";
const OTHER_KEY = "cuenta-2";

describe("FailureLimiter", () => {
  let clock: FixedClock;
  let limiter: FailureLimiter;
  const failTimes = (n: number, key = KEY) => {
    for (let i = 0; i < n; i++) limiter.recordFailure(key);
  };

  beforeEach(() => {
    clock = new FixedClock("2026-12-08T10:00:00Z");
    limiter = new FailureLimiter(clock, LIMITS);
  });

  it("sin fallos no bloquea", () => {
    expect(limiter.check(KEY)).toEqual({ blocked: false });
  });

  it("cuatro fallos no bloquean", () => {
    failTimes(4);

    expect(limiter.check(KEY)).toEqual({ blocked: false });
  });

  it("el quinto fallo bloquea 15 minutos y dice cuántos segundos quedan", () => {
    failTimes(5);

    expect(limiter.check(KEY)).toEqual({ blocked: true, retryAfterSeconds: 900 });
    clock.advance(10 * MINUTE + 500);
    expect(limiter.check(KEY)).toEqual({ blocked: true, retryAfterSeconds: 300 });
  });

  it("la ventana cuenta desde el primer fallo", () => {
    failTimes(4);
    clock.advance(15 * MINUTE);
    failTimes(1);

    expect(limiter.check(KEY)).toEqual({ blocked: false });
  });

  it("el bloqueo termina a los 15 minutos del quinto fallo", () => {
    failTimes(5);
    clock.advance(15 * MINUTE - 1);
    expect(limiter.check(KEY).blocked).toBe(true);

    clock.advance(1);
    expect(limiter.check(KEY)).toEqual({ blocked: false });
  });

  it("los fallos durante el bloqueo no lo alargan", () => {
    failTimes(5);
    clock.advance(10 * MINUTE);
    failTimes(3);

    clock.advance(5 * MINUTE);
    expect(limiter.check(KEY)).toEqual({ blocked: false });
  });

  it("tras un bloqueo que ha terminado, el contador empieza de cero", () => {
    failTimes(5);
    clock.advance(15 * MINUTE);
    failTimes(4);

    expect(limiter.check(KEY)).toEqual({ blocked: false });
  });

  it("recordSuccess pone a cero los fallos de esa clave", () => {
    failTimes(4);
    limiter.recordSuccess(KEY);
    failTimes(4);

    expect(limiter.check(KEY)).toEqual({ blocked: false });
  });

  it("dos claves no se afectan", () => {
    failTimes(5);

    expect(limiter.check(OTHER_KEY)).toEqual({ blocked: false });
    limiter.recordSuccess(OTHER_KEY);
    expect(limiter.check(KEY).blocked).toBe(true);
  });

  it("las entradas vencidas desaparecen", () => {
    for (let i = 0; i < 50; i++) limiter.recordFailure(`cuenta-${i}`);
    expect(limiter.size()).toBe(50);

    clock.advance(15 * MINUTE);
    // The periodic sweep runs every 100 calls.
    for (let i = 0; i < 100; i++) limiter.check(KEY);

    expect(limiter.size()).toBe(0);
  });
});
