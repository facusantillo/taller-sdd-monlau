import { beforeEach, describe, expect, it } from "vitest";
import { type ChangePassword, createChangePassword } from "../../application/change-password.js";
import { type Account, PASSWORD_CHANGE_LIMITS, type PasswordHasher } from "../../domain/accounts.js";
import { FailureLimiter } from "../../domain/failure-limiter.js";
import { ScryptPasswordHasher, TEST_SCRYPT_PARAMS } from "../../infrastructure/security/scrypt-password-hasher.js";
import { FixedClock, MINUTE } from "../support/fixed-clock.js";
import { InMemoryAccountRepository, InMemoryStore } from "../support/in-memory-repositories.js";
import {
  CURRENT_PASSWORD,
  NEW_PASSWORD,
  SHORT_PASSWORD,
  TEMPORARY_PASSWORD_1,
  WRONG_PASSWORD,
} from "../support/passwords.js";

/** The real (cheap) hasher, counting its calls. */
class CountingHasher implements PasswordHasher {
  calls = 0;
  private readonly inner = new ScryptPasswordHasher(TEST_SCRYPT_PARAMS);

  hash(password: string) {
    this.calls += 1;
    return this.inner.hash(password);
  }

  verify(password: string, hash: string) {
    this.calls += 1;
    return this.inner.verify(password, hash);
  }
}

const NOW = "2026-12-08T10:00:00Z";
const session = (tokenHash: string, userId: string) => ({
  tokenHash,
  userId,
  createdAt: new Date(NOW),
  lastSeenAt: new Date(NOW),
});

describe("createChangePassword", () => {
  let store: InMemoryStore;
  let hasher: CountingHasher;
  let clock: FixedClock;
  let limiter: FailureLimiter;
  let changePassword: ChangePassword;
  let ana: Account;

  const stored = () => store.accounts.find((a) => a.id === ana.id)!;
  const change = (currentPassword: string, newPassword: string) =>
    changePassword({ userId: ana.id, tokenHash: "hash-ordenador", currentPassword, newPassword });
  const failTimes = async (n: number) => {
    for (let i = 0; i < n; i++) await change(WRONG_PASSWORD, NEW_PASSWORD);
  };

  beforeEach(async () => {
    store = new InMemoryStore();
    hasher = new CountingHasher();
    clock = new FixedClock(NOW);
    limiter = new FailureLimiter(clock, PASSWORD_CHANGE_LIMITS);
    changePassword = createChangePassword({ accounts: new InMemoryAccountRepository(store), hasher, limiter });
    ana = store.addAccount({
      name: "Ana López",
      email: "ana@ejemplo.es",
      passwordHash: await hasher.hash(CURRENT_PASSWORD),
    });
    store.sessions.push(session("hash-ordenador", ana.id), session("hash-movil", ana.id));
    hasher.calls = 0;
  });

  it("Cambio voluntario: el hash guardado verifica la nueva y no la antigua", async () => {
    expect(await change(CURRENT_PASSWORD, NEW_PASSWORD)).toEqual({ kind: "ok" });

    expect(await hasher.verify(NEW_PASSWORD, stored().passwordHash)).toBe(true);
    expect(await hasher.verify(CURRENT_PASSWORD, stored().passwordHash)).toBe(false);
  });

  it("Cambio de la contraseña temporal: mustChangePassword pasa a false", async () => {
    stored().passwordHash = await hasher.hash(TEMPORARY_PASSWORD_1);
    stored().mustChangePassword = true;

    expect(await change(TEMPORARY_PASSWORD_1, NEW_PASSWORD)).toEqual({ kind: "ok" });

    expect(stored().mustChangePassword).toBe(false);
  });

  it("Contraseña actual incorrecta: no cambia nada, no cierra sesiones y suma un fallo", async () => {
    const before = stored().passwordHash;

    expect(await change(WRONG_PASSWORD, NEW_PASSWORD)).toEqual({ kind: "invalid-current-password" });

    expect(stored().passwordHash).toBe(before);
    expect(store.sessions).toHaveLength(2);
    expect(limiter.size()).toBe(1);
  });

  it("Nueva demasiado corta: invalid-new-password sin consultar el límite ni el hasher", async () => {
    expect(await change(CURRENT_PASSWORD, SHORT_PASSWORD)).toEqual({
      kind: "invalid-new-password",
      reason: "TOO_SHORT",
    });

    expect(hasher.calls).toBe(0);
    expect(limiter.size()).toBe(0);
  });

  it("Nueva igual a la actual: invalid-new-password y la contraseña sigue siendo temporal", async () => {
    stored().mustChangePassword = true;
    const before = stored().passwordHash;

    expect(await change(CURRENT_PASSWORD, CURRENT_PASSWORD)).toEqual({
      kind: "invalid-new-password",
      reason: "SAME_AS_CURRENT",
    });

    expect(hasher.calls).toBe(0);
    expect(stored().passwordHash).toBe(before);
    expect(stored().mustChangePassword).toBe(true);
  });

  it("La sesión de otro dispositivo deja de valer: solo queda la sesión indicada", async () => {
    await change(CURRENT_PASSWORD, NEW_PASSWORD);

    expect(store.sessions.map((s) => s.tokenHash)).toEqual(["hash-ordenador"]);
  });

  it("Las sesiones de otras personas siguen abiertas", async () => {
    const luis = store.addAccount({ email: "luis@ejemplo.es", passwordHash: "x" });
    store.sessions.push(session("hash-luis", luis.id));

    await change(CURRENT_PASSWORD, NEW_PASSWORD);

    expect(store.sessions.map((s) => s.tokenHash).sort()).toEqual(["hash-luis", "hash-ordenador"]);
  });

  it("Sexto intento tras cinco fallos: throttled aunque la actual sea correcta", async () => {
    await failTimes(5);
    const before = stored().passwordHash;

    expect(await change(CURRENT_PASSWORD, NEW_PASSWORD)).toEqual({ kind: "throttled", retryAfterSeconds: 900 });

    expect(stored().passwordHash).toBe(before);
  });

  it("Cuatro fallos no bloquean, y el acierto los pone a cero", async () => {
    await failTimes(4);

    expect(await change(CURRENT_PASSWORD, NEW_PASSWORD)).toEqual({ kind: "ok" });
    expect(limiter.size()).toBe(0);
  });

  it("El bloqueo termina a los 15 minutos del quinto fallo", async () => {
    await failTimes(5);
    clock.advance(15 * MINUTE);

    expect(await change(CURRENT_PASSWORD, NEW_PASSWORD)).toEqual({ kind: "ok" });
  });

  it("el límite cuenta por cuenta: los fallos de otra persona no bloquean", async () => {
    const luis = store.addAccount({ email: "luis@ejemplo.es", passwordHash: await hasher.hash(CURRENT_PASSWORD) });
    for (let i = 0; i < 5; i++) {
      await changePassword({ userId: luis.id, tokenHash: "hash-luis", currentPassword: WRONG_PASSWORD, newPassword: NEW_PASSWORD });
    }

    expect(await change(CURRENT_PASSWORD, NEW_PASSWORD)).toEqual({ kind: "ok" });
  });
});
