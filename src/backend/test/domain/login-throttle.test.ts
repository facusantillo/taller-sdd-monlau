import { beforeEach, describe, expect, it } from "vitest";
import { LoginThrottle } from "../../domain/login-throttle.js";
import { FixedClock, MINUTE } from "../support/fixed-clock.js";

// Limits decided by the person (D-59): 5 failures per e-mail or 20 per IP in
// 15 minutes block that e-mail or IP for 15 minutes.

const IP = "203.0.113.7";
const OTHER_IP = "198.51.100.4";
const EMAIL = "ana@ejemplo.es";

describe("LoginThrottle", () => {
  let clock: FixedClock;
  let throttle: LoginThrottle;
  const failTimes = (n: number, email = EMAIL, ip = IP) => {
    for (let i = 0; i < n; i++) throttle.recordFailure(email, ip);
  };

  beforeEach(() => {
    clock = new FixedClock("2026-12-08T10:00:00Z");
    throttle = new LoginThrottle(clock);
  });

  it("sin fallos no bloquea", () => {
    expect(throttle.check(EMAIL, IP)).toEqual({ blocked: false });
  });

  it("Cuatro fallos no bloquean", () => {
    failTimes(4);

    expect(throttle.check(EMAIL, IP)).toEqual({ blocked: false });
  });

  it("el quinto fallo bloquea el correo 15 minutos y dice cuántos segundos quedan", () => {
    failTimes(5);

    expect(throttle.check(EMAIL, IP)).toEqual({ blocked: true, retryAfterSeconds: 900 });
    clock.advance(10 * MINUTE + 500);
    expect(throttle.check(EMAIL, IP)).toEqual({ blocked: true, retryAfterSeconds: 300 });
  });

  it("el bloqueo del correo vale desde cualquier origen", () => {
    failTimes(5);

    expect(throttle.check(EMAIL, OTHER_IP).blocked).toBe(true);
  });

  it("El bloqueo termina a los 15 minutos del quinto fallo", () => {
    failTimes(5);
    clock.advance(15 * MINUTE - 1);
    expect(throttle.check(EMAIL, IP).blocked).toBe(true);

    clock.advance(1);
    expect(throttle.check(EMAIL, IP)).toEqual({ blocked: false });
  });

  it("tras un bloqueo que ha terminado, el contador empieza de cero", () => {
    failTimes(5);
    clock.advance(15 * MINUTE);
    throttle.check(EMAIL, IP);

    failTimes(4);
    expect(throttle.check(EMAIL, IP)).toEqual({ blocked: false });
  });

  it("la ventana de 15 minutos cuenta desde el primer fallo: fallos más antiguos no suman", () => {
    failTimes(4);
    clock.advance(15 * MINUTE);
    failTimes(1);

    expect(throttle.check(EMAIL, IP)).toEqual({ blocked: false });
  });

  it("cinco fallos dentro de la ventana bloquean aunque estén repartidos", () => {
    for (let i = 0; i < 5; i++) {
      throttle.recordFailure(EMAIL, IP);
      clock.advance(3 * MINUTE);
    }

    expect(throttle.check(EMAIL, IP).blocked).toBe(true);
  });

  it("un acierto pone a cero los fallos del correo", () => {
    failTimes(4);
    throttle.recordSuccess(EMAIL);
    failTimes(4);

    expect(throttle.check(EMAIL, IP)).toEqual({ blocked: false });
  });

  it("un acierto no pone a cero los fallos del origen", () => {
    for (let i = 0; i < 19; i++) throttle.recordFailure(`persona${i}@ejemplo.es`, IP);
    throttle.recordSuccess(EMAIL);
    throttle.recordFailure("otra@ejemplo.es", IP);

    expect(throttle.check("nueva@ejemplo.es", IP).blocked).toBe(true);
  });

  it("los correos se cuentan por separado", () => {
    failTimes(5, "ana@ejemplo.es");

    expect(throttle.check("luis@ejemplo.es", OTHER_IP)).toEqual({ blocked: false });
  });

  it("Muchos correos desde el mismo origen: 20 fallos bloquean el origen para cualquier correo", () => {
    for (let i = 0; i < 19; i++) throttle.recordFailure(`persona${i}@ejemplo.es`, IP);
    expect(throttle.check("nueva@ejemplo.es", IP)).toEqual({ blocked: false });

    throttle.recordFailure("persona19@ejemplo.es", IP);
    expect(throttle.check("nueva@ejemplo.es", IP)).toEqual({ blocked: true, retryAfterSeconds: 900 });
  });

  it("Otro origen no queda bloqueado", () => {
    for (let i = 0; i < 20; i++) throttle.recordFailure(`persona${i}@ejemplo.es`, IP);

    expect(throttle.check("nueva@ejemplo.es", OTHER_IP)).toEqual({ blocked: false });
  });

  it("con correo y origen bloqueados, Retry-After es el mayor de los dos", () => {
    for (let i = 0; i < 19; i++) throttle.recordFailure(`persona${i}@ejemplo.es`, IP);
    clock.advance(5 * MINUTE);
    failTimes(5, EMAIL, IP);

    expect(throttle.check(EMAIL, IP)).toEqual({ blocked: true, retryAfterSeconds: 900 });
  });

  it("las entradas vencidas desaparecen para que la memoria no crezca sin límite", () => {
    for (let i = 0; i < 50; i++) throttle.recordFailure(`persona${i}@ejemplo.es`, `10.0.0.${i}`);
    expect(throttle.size()).toBe(100);

    clock.advance(16 * MINUTE);
    for (let i = 0; i < 200; i++) throttle.check(`nadie${i}@ejemplo.es`, IP);

    expect(throttle.size()).toBe(0);
  });
});
