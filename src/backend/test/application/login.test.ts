import { beforeEach, describe, expect, it } from "vitest";
import { createLogin, type Login } from "../../application/login.js";
import type { PasswordHasher } from "../../domain/accounts.js";
import { LoginThrottle } from "../../domain/login-throttle.js";
import { ScryptPasswordHasher, TEST_SCRYPT_PARAMS } from "../../infrastructure/security/scrypt-password-hasher.js";
import { FixedClock } from "../support/fixed-clock.js";
import {
  InMemoryAccountRepository,
  InMemorySessionRepository,
  InMemoryStore,
  SequentialSessionTokens,
} from "../support/in-memory-repositories.js";
import { TEMPORARY_PASSWORD_1 } from "../support/passwords.js";

const IP = "203.0.113.7";
const PASSWORD = TEMPORARY_PASSWORD_1;

/** The real (cheap) hasher, counting the calls to verify. */
class CountingHasher implements PasswordHasher {
  verifications: string[] = [];
  private readonly inner = new ScryptPasswordHasher(TEST_SCRYPT_PARAMS);

  hash(password: string) {
    return this.inner.hash(password);
  }

  verify(password: string, hash: string) {
    this.verifications.push(hash);
    return this.inner.verify(password, hash);
  }
}

describe("createLogin", () => {
  let store: InMemoryStore;
  let accounts: InMemoryAccountRepository;
  let hasher: CountingHasher;
  let throttle: LoginThrottle;
  let clock: FixedClock;
  let login: Login;
  let dummyHash: string;

  beforeEach(async () => {
    store = new InMemoryStore();
    accounts = new InMemoryAccountRepository(store);
    hasher = new CountingHasher();
    clock = new FixedClock("2026-12-08T10:00:00Z");
    throttle = new LoginThrottle(clock);
    dummyHash = await hasher.hash("contraseña-ficticia");
    login = createLogin({
      accounts,
      sessions: new InMemorySessionRepository(store),
      tokens: new SequentialSessionTokens(),
      hasher,
      throttle,
      clock,
      dummyHash,
    });
    store.addAccount({
      name: "Ana López",
      email: "ana@ejemplo.es",
      passwordHash: await hasher.hash(PASSWORD),
      role: "MANAGER",
      mustChangePassword: true,
    });
  });

  const ana = () => store.accounts.find((a) => a.email === "ana@ejemplo.es")!;

  it("Credenciales correctas: crea la sesión con el hash del token y devuelve el token y el perfil", async () => {
    const result = await login({ email: "ana@ejemplo.es", password: PASSWORD, ip: IP });

    expect(result).toEqual({
      kind: "ok",
      token: "token-1",
      profile: { id: ana().id, name: "Ana López", email: "ana@ejemplo.es", role: "MANAGER", mustChangePassword: true },
    });
    expect(store.sessions).toEqual([
      {
        tokenHash: "hash(token-1)",
        userId: ana().id,
        createdAt: new Date("2026-12-08T10:00:00Z"),
        lastSeenAt: new Date("2026-12-08T10:00:00Z"),
      },
    ]);
  });

  it("el perfil devuelto no incluye el hash de la contraseña", async () => {
    const result = await login({ email: "ana@ejemplo.es", password: PASSWORD, ip: IP });

    expect(JSON.stringify(result)).not.toContain(ana().passwordHash);
    expect(result.kind === "ok" && "passwordHash" in result.profile).toBe(false);
  });

  it("Correo con otras mayúsculas y espacios: entra igual", async () => {
    const result = await login({ email: " Ana@Ejemplo.ES ", password: PASSWORD, ip: IP });

    expect(result.kind).toBe("ok");
  });

  it("Contraseña incorrecta: invalid-credentials y ninguna sesión", async () => {
    expect(await login({ email: "ana@ejemplo.es", password: "otra-contraseña", ip: IP })).toEqual({
      kind: "invalid-credentials",
    });
    expect(store.sessions).toEqual([]);
  });

  it("Correo desconocido: invalid-credentials, y la contraseña se verifica igualmente contra el hash ficticio", async () => {
    expect(await login({ email: "nadie@ejemplo.es", password: PASSWORD, ip: IP })).toEqual({
      kind: "invalid-credentials",
    });
    expect(hasher.verifications).toEqual([dummyHash]);
    expect(store.sessions).toEqual([]);
  });

  it("Cuenta desactivada: invalid-credentials aunque la contraseña sea correcta", async () => {
    ana().active = false;

    expect(await login({ email: "ana@ejemplo.es", password: PASSWORD, ip: IP })).toEqual({
      kind: "invalid-credentials",
    });
    expect(hasher.verifications).toHaveLength(1);
    expect(store.sessions).toEqual([]);
  });

  it("cada fallo suma en el limitador: tras 5, el correo queda bloqueado", async () => {
    for (let i = 0; i < 5; i++) await login({ email: "ana@ejemplo.es", password: "mal", ip: IP });

    expect(throttle.check("ana@ejemplo.es", IP)).toEqual({ blocked: true, retryAfterSeconds: 900 });
  });

  it("con el correo bloqueado responde throttled sin consultar las cuentas ni verificar la contraseña", async () => {
    for (let i = 0; i < 5; i++) await login({ email: "ana@ejemplo.es", password: "mal", ip: IP });
    const lookups = accounts.lookups;
    const verifications = hasher.verifications.length;

    const result = await login({ email: "ana@ejemplo.es", password: PASSWORD, ip: IP });

    expect(result).toEqual({ kind: "throttled", retryAfterSeconds: 900 });
    expect(accounts.lookups).toBe(lookups);
    expect(hasher.verifications).toHaveLength(verifications);
    expect(store.sessions).toEqual([]);
  });

  it("el limitador usa el correo normalizado", async () => {
    for (let i = 0; i < 5; i++) await login({ email: ` ANA@ejemplo.es${" ".repeat(i)}`, password: "mal", ip: IP });

    expect((await login({ email: "ana@ejemplo.es", password: PASSWORD, ip: IP })).kind).toBe("throttled");
  });

  it("un acierto pone a cero los fallos del correo", async () => {
    for (let i = 0; i < 4; i++) await login({ email: "ana@ejemplo.es", password: "mal", ip: IP });
    expect((await login({ email: "ana@ejemplo.es", password: PASSWORD, ip: IP })).kind).toBe("ok");
    for (let i = 0; i < 4; i++) await login({ email: "ana@ejemplo.es", password: "mal", ip: IP });

    expect((await login({ email: "ana@ejemplo.es", password: PASSWORD, ip: IP })).kind).toBe("ok");
  });
});
