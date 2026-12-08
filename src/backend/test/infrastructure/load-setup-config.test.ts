import { describe, expect, it } from "vitest";
import { ConfigError } from "../../infrastructure/config/load-config.js";
import { loadSetupConfig } from "../../infrastructure/config/load-setup-config.js";
import { TEMPORARY_PASSWORD_1, TEMPORARY_PASSWORD_2 } from "../support/passwords.js";

// Data of the installation command (D-60): validated before anything is
// created, naming each failing variable and never printing a value.

const VALID = {
  SETUP_MANAGER1_NAME: "Ana López",
  SETUP_MANAGER1_EMAIL: "ana@ejemplo.es",
  SETUP_MANAGER1_PASSWORD: TEMPORARY_PASSWORD_1,
  SETUP_MANAGER2_NAME: "Luis Pérez",
  SETUP_MANAGER2_EMAIL: "luis@ejemplo.es",
  SETUP_MANAGER2_PASSWORD: TEMPORARY_PASSWORD_2,
};

function failure(env: Record<string, string | undefined>): string {
  try {
    loadSetupConfig(env);
  } catch (err) {
    expect(err).toBeInstanceOf(ConfigError);
    return (err as ConfigError).message;
  }
  throw new Error("loadSetupConfig debía fallar y no lo hizo");
}

describe("loadSetupConfig", () => {
  it("devuelve los dos responsables y ningún mes de inicio si no se indica", () => {
    expect(loadSetupConfig(VALID)).toEqual({
      managers: [
        { name: "Ana López", email: "ana@ejemplo.es", password: TEMPORARY_PASSWORD_1 },
        { name: "Luis Pérez", email: "luis@ejemplo.es", password: TEMPORARY_PASSWORD_2 },
      ],
      startMonth: undefined,
    });
  });

  it("quita los espacios a los lados del nombre y del correo, pero no de la contraseña", () => {
    const config = loadSetupConfig({
      ...VALID,
      SETUP_MANAGER1_NAME: "  Ana López ",
      SETUP_MANAGER1_EMAIL: " ana@ejemplo.es ",
      SETUP_MANAGER1_PASSWORD: " con-espacios-2026 ",
    });

    expect(config.managers[0]).toEqual({ name: "Ana López", email: "ana@ejemplo.es", password: " con-espacios-2026 " });
  });

  it("devuelve el mes de inicio indicado con forma AAAA-MM", () => {
    expect(loadSetupConfig({ ...VALID, SETUP_START_MONTH: "2026-11" }).startMonth).toBe("2026-11");
  });

  it.each(Object.keys(VALID))("Falta una variable: nombra %s", (name) => {
    const message = failure({ ...VALID, [name]: undefined });

    expect(message).toContain(name);
  });

  it("una variable vacía cuenta como no definida", () => {
    expect(failure({ ...VALID, SETUP_MANAGER2_EMAIL: "" })).toContain("SETUP_MANAGER2_EMAIL");
  });

  it("rechaza un nombre que solo tiene espacios", () => {
    expect(failure({ ...VALID, SETUP_MANAGER1_NAME: "   " })).toContain("SETUP_MANAGER1_NAME");
  });

  it("rechaza un nombre de 101 caracteres y acepta uno de 100", () => {
    expect(failure({ ...VALID, SETUP_MANAGER2_NAME: "a".repeat(101) })).toContain("SETUP_MANAGER2_NAME");
    expect(loadSetupConfig({ ...VALID, SETUP_MANAGER2_NAME: "a".repeat(100) }).managers[1].name).toHaveLength(100);
  });

  it("rechaza un correo mal formado sin mostrarlo", () => {
    const message = failure({ ...VALID, SETUP_MANAGER1_EMAIL: "ana-en-ejemplo.es" });

    expect(message).toContain("SETUP_MANAGER1_EMAIL");
    expect(message).not.toContain("ana-en-ejemplo.es");
  });

  it("Contraseña temporal demasiado corta: nombra la variable, pide 12 caracteres y no muestra la contraseña", () => {
    const message = failure({ ...VALID, SETUP_MANAGER1_PASSWORD: "corta-123" });

    expect(message).toContain("SETUP_MANAGER1_PASSWORD");
    expect(message).toContain("12");
    expect(message).not.toContain("corta-123");
  });

  it("acepta una contraseña de exactamente 12 caracteres y rechaza una de 11", () => {
    expect(loadSetupConfig({ ...VALID, SETUP_MANAGER2_PASSWORD: "123456789012" }).managers[1].password).toBe("123456789012");
    expect(failure({ ...VALID, SETUP_MANAGER2_PASSWORD: "12345678901" })).toContain("SETUP_MANAGER2_PASSWORD");
  });

  it("rechaza un mes de inicio con otra forma y dice qué meses se admiten", () => {
    const message = failure({ ...VALID, SETUP_START_MONTH: "diciembre" });

    expect(message).toContain("SETUP_START_MONTH");
    expect(message).toContain("AAAA-MM");
    expect(message).toMatch(/mes en curso o el anterior/);
  });

  it("nombra todas las variables que fallan a la vez y ninguna contraseña", () => {
    const message = failure({ SETUP_MANAGER1_PASSWORD: "corta-123" });

    for (const name of Object.keys(VALID)) expect(message).toContain(name);
    expect(message).not.toContain("corta-123");
  });
});
