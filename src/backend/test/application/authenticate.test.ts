import { beforeEach, describe, expect, it } from "vitest";
import { createAuthenticate, type Authenticate } from "../../application/authenticate.js";
import { createLogout, type Logout } from "../../application/logout.js";
import type { Account } from "../../domain/accounts.js";
import { DAY, FixedClock, MINUTE } from "../support/fixed-clock.js";
import {
  InMemoryAccountRepository,
  InMemorySessionRepository,
  InMemoryStore,
  SequentialSessionTokens,
} from "../support/in-memory-repositories.js";

const START = "2026-12-08T10:00:00Z";

describe("createAuthenticate", () => {
  let store: InMemoryStore;
  let clock: FixedClock;
  let tokens: SequentialSessionTokens;
  let authenticate: Authenticate;
  let ana: Account;

  beforeEach(() => {
    store = new InMemoryStore();
    clock = new FixedClock(START);
    tokens = new SequentialSessionTokens();
    authenticate = createAuthenticate({
      accounts: new InMemoryAccountRepository(store),
      sessions: new InMemorySessionRepository(store),
      tokens,
      clock,
    });
    ana = store.addAccount({
      name: "Ana López",
      email: "ana@ejemplo.es",
      passwordHash: "hash-secreto",
      role: "MANAGER",
      mustChangePassword: true,
    });
  });

  /** A session of Ana last used `ago` ms before the clock. */
  const sessionUsed = (ago: number) => {
    const { token, tokenHash } = tokens.generate();
    const lastSeenAt = new Date(clock.now().getTime() - ago);
    store.sessions.push({ tokenHash, userId: ana.id, createdAt: lastSeenAt, lastSeenAt });
    return { token, tokenHash };
  };

  it("con una sesión válida devuelve el perfil (sin hash) y el hash del token", async () => {
    const { token, tokenHash } = sessionUsed(MINUTE);

    expect(await authenticate(token)).toEqual({
      kind: "ok",
      tokenHash,
      profile: { id: ana.id, name: "Ana López", email: "ana@ejemplo.es", role: "MANAGER", mustChangePassword: true },
    });
  });

  it("Sesión usada dentro del plazo (29 días): válida, y vuelve a contar 30 días desde ahora", async () => {
    const { token } = sessionUsed(29 * DAY);

    expect((await authenticate(token)).kind).toBe("ok");
    expect(store.sessions[0]!.lastSeenAt).toEqual(new Date(START));

    clock.advance(30 * DAY);
    expect((await authenticate(token)).kind).toBe("ok");
  });

  it("exactamente 30 días sin uso todavía vale", async () => {
    const { token } = sessionUsed(30 * DAY);

    expect((await authenticate(token)).kind).toBe("ok");
  });

  it("Sesión sin usar más de 30 días (30 días y 1 minuto): no vale y se borra", async () => {
    const { token } = sessionUsed(30 * DAY + MINUTE);

    expect(await authenticate(token)).toEqual({ kind: "unauthenticated" });
    expect(store.sessions).toEqual([]);
    expect(await authenticate(token)).toEqual({ kind: "unauthenticated" });
  });

  it("un token que no corresponde a ninguna sesión no vale", async () => {
    sessionUsed(MINUTE);

    expect(await authenticate("token-inventado")).toEqual({ kind: "unauthenticated" });
  });

  it("una sesión de una cuenta desactivada no vale", async () => {
    const { token } = sessionUsed(MINUTE);
    ana.active = false;

    expect(await authenticate(token)).toEqual({ kind: "unauthenticated" });
  });
});

describe("createLogout", () => {
  it("borra solo la sesión indicada: las demás de la misma persona siguen", async () => {
    const store = new InMemoryStore();
    const logout: Logout = createLogout({ sessions: new InMemorySessionRepository(store) });
    const at = new Date(START);
    store.sessions.push(
      { tokenHash: "hash(movil)", userId: "u1", createdAt: at, lastSeenAt: at },
      { tokenHash: "hash(ordenador)", userId: "u1", createdAt: at, lastSeenAt: at },
    );

    await logout("hash(movil)");

    expect(store.sessions.map((s) => s.tokenHash)).toEqual(["hash(ordenador)"]);
  });
});
