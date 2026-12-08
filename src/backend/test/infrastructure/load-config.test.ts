import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../../infrastructure/config/load-config.js";

const VALID = { DATABASE_URL: "postgresql://expense:ejemplo@localhost:5432/expense_tracker" };
const CWD = resolve("/repo/src/backend");

/** Runs loadConfig expecting a ConfigError and returns its message. */
function failure(env: Record<string, string | undefined>): string {
  try {
    loadConfig(env, CWD);
  } catch (err) {
    expect(err).toBeInstanceOf(ConfigError);
    return (err as ConfigError).message;
  }
  throw new Error("loadConfig debía fallar y no lo hizo");
}

describe("loadConfig: zona horaria de la instalación", () => {
  it("Sin zona horaria configurada: Europe/Madrid", () => {
    expect(loadConfig(VALID, CWD).timezone).toBe("Europe/Madrid");
  });

  it("Zona horaria configurada: se acepta Atlantic/Canary", () => {
    expect(loadConfig({ ...VALID, APP_TIMEZONE: "Atlantic/Canary" }, CWD).timezone).toBe("Atlantic/Canary");
  });

  it("Zona horaria no válida: se rechaza nombrando APP_TIMEZONE", () => {
    const message = failure({ ...VALID, APP_TIMEZONE: "Europa/Madriz" });
    expect(message).toContain("APP_TIMEZONE");
  });

  it("una variable vacía cuenta como no definida", () => {
    expect(loadConfig({ ...VALID, APP_TIMEZONE: "" }, CWD).timezone).toBe("Europe/Madrid");
  });
});

describe("loadConfig: configuración obligatoria", () => {
  it("Falta la cadena de conexión: se rechaza nombrando DATABASE_URL", () => {
    expect(failure({})).toContain("DATABASE_URL");
  });

  it("Valor mal formado sin revelar el secreto", () => {
    const message = failure({ DATABASE_URL: "clave-secreta-123" });
    expect(message).toContain("DATABASE_URL");
    expect(message).not.toContain("clave-secreta-123");
  });

  it("una URL que no es de PostgreSQL se rechaza sin mostrar su valor", () => {
    const message = failure({ DATABASE_URL: "mysql://root:otra-clave@db/x" });
    expect(message).toContain("DATABASE_URL");
    expect(message).not.toContain("otra-clave");
  });

  it("Puerto no válido: se rechaza nombrando PORT", () => {
    expect(failure({ ...VALID, PORT: "ochenta" })).toContain("PORT");
    expect(failure({ ...VALID, PORT: "70000" })).toContain("PORT");
  });

  it("PORT=0 se acepta (puerto libre, para los tests) y por defecto es 3000", () => {
    expect(loadConfig({ ...VALID, PORT: "0" }, CWD).port).toBe(0);
    expect(loadConfig(VALID, CWD).port).toBe(3000);
  });

  it("nombra todas las variables que fallan a la vez", () => {
    const message = failure({ APP_TIMEZONE: "Europa/Madriz", PORT: "ochenta" });
    expect(message).toContain("DATABASE_URL");
    expect(message).toContain("APP_TIMEZONE");
    expect(message).toContain("PORT");
  });

  it("NODE_ENV fuera de development, test o production se rechaza", () => {
    expect(failure({ ...VALID, NODE_ENV: "staging" })).toContain("NODE_ENV");
  });
});

describe("loadConfig: interfaz compilada (WEB_DIST_DIR)", () => {
  it("en producción, por defecto es src/frontend/dist del repositorio", () => {
    const config = loadConfig({ ...VALID, NODE_ENV: "production" }, CWD);
    expect(config.webDistDir).toBe(resolve(CWD, "../frontend/dist"));
  });

  it("fuera de producción no hay interfaz que servir salvo que se configure", () => {
    expect(loadConfig(VALID, CWD).webDistDir).toBeUndefined();
    expect(loadConfig({ ...VALID, WEB_DIST_DIR: "/tmp/web" }, CWD).webDistDir).toBe(resolve(CWD, "/tmp/web"));
  });
});
