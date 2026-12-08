import { describe, expect, it } from "vitest";
import {
  PRODUCTION_SCRYPT_PARAMS,
  ScryptPasswordHasher,
  TEST_SCRYPT_PARAMS,
} from "../../infrastructure/security/scrypt-password-hasher.js";
import { TEMPORARY_PASSWORD_1 } from "../support/passwords.js";

// Cheap parameters keep these tests fast; one test checks that production
// uses the real ones (D-57).

const hasher = new ScryptPasswordHasher(TEST_SCRYPT_PARAMS);

describe("ScryptPasswordHasher", () => {
  it("verify acepta la contraseña correcta y rechaza otra", async () => {
    const hash = await hasher.hash(TEMPORARY_PASSWORD_1);

    expect(await hasher.verify(TEMPORARY_PASSWORD_1, hash)).toBe(true);
    expect(await hasher.verify("Temporal-Uno-2027", hash)).toBe(false);
  });

  it("dos hashes de la misma contraseña son distintos (sal propia)", async () => {
    const [a, b] = await Promise.all([hasher.hash("misma-contraseña"), hasher.hash("misma-contraseña")]);

    expect(a).not.toBe(b);
  });

  it("guarda el algoritmo y sus parámetros junto a la sal y la clave, sin la contraseña", async () => {
    const hash = await hasher.hash(TEMPORARY_PASSWORD_1);

    expect(hash).toMatch(/^scrypt\$1024\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(hash).not.toContain(TEMPORARY_PASSWORD_1);
  });

  it("verifica un hash hecho con otros parámetros", async () => {
    const other = new ScryptPasswordHasher({ N: 2 ** 11, r: 8, p: 1 });
    const hash = await other.hash(TEMPORARY_PASSWORD_1);

    expect(await hasher.verify(TEMPORARY_PASSWORD_1, hash)).toBe(true);
  });

  it("rechaza, sin lanzar, un hash con formato desconocido", async () => {
    expect(await hasher.verify("x", "bcrypt$algo")).toBe(false);
    expect(await hasher.verify("x", "")).toBe(false);
  });

  it("en producción usa N = 2^17, r = 8 y p = 1", () => {
    expect(PRODUCTION_SCRYPT_PARAMS).toEqual({ N: 2 ** 17, r: 8, p: 1 });
    expect(new ScryptPasswordHasher().params).toEqual(PRODUCTION_SCRYPT_PARAMS);
  });
});
