import { beforeEach, describe, expect, it } from "vitest";
import { createCheckInstallation } from "../../application/check-installation.js";
import { createInstall, type InstallInput } from "../../application/install.js";
import { ScryptPasswordHasher, TEST_SCRYPT_PARAMS } from "../../infrastructure/security/scrypt-password-hasher.js";
import { FixedClock } from "../support/fixed-clock.js";
import { InMemoryInstallationRepository, InMemoryStore } from "../support/in-memory-repositories.js";
import { OTHER_PASSWORD_1, OTHER_PASSWORD_2, SHARED_PASSWORD, TEMPORARY_PASSWORD_1, TEMPORARY_PASSWORD_2 } from "../support/passwords.js";

const MADRID = "Europe/Madrid";
const hasher = new ScryptPasswordHasher(TEST_SCRYPT_PARAMS);

const INPUT: InstallInput = {
  managers: [
    { name: "Ana López", email: "ana@ejemplo.es", password: TEMPORARY_PASSWORD_1 },
    { name: "Luis Pérez", email: "luis@ejemplo.es", password: TEMPORARY_PASSWORD_2 },
  ],
  startMonth: undefined,
};

describe("createInstall", () => {
  let store: InMemoryStore;
  let clock: FixedClock;
  const install = () =>
    createInstall({ installations: new InMemoryInstallationRepository(store), hasher, clock, timeZone: MADRID });

  beforeEach(() => {
    store = new InMemoryStore();
    clock = new FixedClock("2026-12-08T10:00:00Z");
  });

  it("Instalación con los valores por defecto: dos responsables activos con contraseña temporal y el mes en curso", async () => {
    const result = await install()(INPUT);

    expect(result).toEqual({
      kind: "installed",
      managers: [
        { name: "Ana López", email: "ana@ejemplo.es" },
        { name: "Luis Pérez", email: "luis@ejemplo.es" },
      ],
      startMonth: "2026-12",
    });
    expect(store.accounts).toHaveLength(2);
    for (const account of store.accounts) {
      expect(account).toMatchObject({ role: "MANAGER", active: true, mustChangePassword: true });
    }
    expect(store.installation).toEqual({ startMonth: "2026-12" });
  });

  it("Correo guardado sin distinguir mayúsculas: se guarda en minúsculas y sin espacios", async () => {
    await install()({
      ...INPUT,
      managers: [{ ...INPUT.managers[0], email: " Ana.Lopez@Ejemplo.es " }, INPUT.managers[1]],
    });

    expect(store.accounts.map((a) => a.email)).toContain("ana.lopez@ejemplo.es");
  });

  it("Los dos correos coinciden: se rechaza sin llegar al repositorio", async () => {
    const result = await install()({
      ...INPUT,
      managers: [
        { ...INPUT.managers[0], email: "ana@ejemplo.es" },
        { ...INPUT.managers[1], email: "ANA@ejemplo.es" },
      ],
    });

    expect(result).toEqual({ kind: "duplicate-email" });
    expect(store.installCalls).toBe(0);
    expect(store.accounts).toHaveLength(0);
  });

  it("Mes anterior indicado: se acepta", async () => {
    const result = await install()({ ...INPUT, startMonth: "2026-11" });

    expect(result).toMatchObject({ kind: "installed", startMonth: "2026-11" });
    expect(store.installation).toEqual({ startMonth: "2026-11" });
  });

  it("Cambio de mes según la zona horaria: 2026-11-30T23:30Z instala en 2026-12", async () => {
    clock.set("2026-11-30T23:30:00Z");

    expect(await install()(INPUT)).toMatchObject({ kind: "installed", startMonth: "2026-12" });
  });

  it.each(["2026-10", "2027-01"])("Mes no admitido (%s): dice qué meses se admiten y no crea nada", async (month) => {
    const result = await install()({ ...INPUT, startMonth: month });

    expect(result).toEqual({ kind: "invalid-start-month", allowed: ["2026-12", "2026-11"] });
    expect(store.installCalls).toBe(0);
    expect(store.accounts).toHaveLength(0);
  });

  it("Ya hay cuentas: devuelve already-installed y no cambia nada", async () => {
    await install()(INPUT);
    const before = structuredClone(store.accounts);

    const result = await install()({
      managers: [
        { name: "Otra", email: "otra@ejemplo.es", password: OTHER_PASSWORD_1 },
        { name: "Otro", email: "otro@ejemplo.es", password: OTHER_PASSWORD_2 },
      ],
      startMonth: undefined,
    });

    expect(result).toEqual({ kind: "already-installed" });
    expect(store.accounts).toEqual(before);
    expect(store.installation).toEqual({ startMonth: "2026-12" });
  });

  it("La contraseña no se guarda en claro, pero permite verificarla", async () => {
    await install()(INPUT);
    const ana = store.accounts.find((a) => a.email === "ana@ejemplo.es")!;

    expect(JSON.stringify(store.accounts)).not.toContain(TEMPORARY_PASSWORD_1);
    expect(JSON.stringify(store.accounts)).not.toContain(TEMPORARY_PASSWORD_2);
    expect(await hasher.verify(TEMPORARY_PASSWORD_1, ana.passwordHash)).toBe(true);
  });

  it("Misma contraseña, hashes distintos", async () => {
    await install()({
      ...INPUT,
      managers: [
        { ...INPUT.managers[0], password: SHARED_PASSWORD },
        { ...INPUT.managers[1], password: SHARED_PASSWORD },
      ],
    });

    const [a, b] = store.accounts.map((account) => account.passwordHash);
    expect(a).not.toBe(b);
  });
});

describe("createCheckInstallation", () => {
  it("dice pending si no hay ninguna cuenta e installed si hay alguna", async () => {
    const store = new InMemoryStore();
    const check = createCheckInstallation({ installations: new InMemoryInstallationRepository(store) });

    expect(await check()).toBe("pending");
    store.addAccount({ email: "ana@ejemplo.es", passwordHash: "x" });
    expect(await check()).toBe("installed");
  });
});
