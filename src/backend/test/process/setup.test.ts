import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TEMPORARY_PASSWORD_1, TEMPORARY_PASSWORD_2 } from "../support/passwords.js";

// These tests start the installation command (setup.ts) as a separate process
// with a controlled environment: nothing is inherited from the developer's
// shell and no .env is loaded. They never reach a database: either the data is
// invalid (checked before connecting) or the database URL points to a closed
// port. The full path against PostgreSQL is checked by hand (task 9.1).

const BACKEND_DIR = fileURLToPath(new URL("../../", import.meta.url));
const VALID_URL = "postgresql://expense:ejemplo@127.0.0.1:5432/expense_tracker";
const CLOSED_PORT_URL = "postgresql://expense:ejemplo@127.0.0.1:1/expense_tracker";
const TIMEOUT_MS = 30_000;

const PASSWORDS = { first: TEMPORARY_PASSWORD_1, second: TEMPORARY_PASSWORD_2 };
const MANAGERS = {
  SETUP_MANAGER1_NAME: "Ana López",
  SETUP_MANAGER1_EMAIL: "ana@ejemplo.es",
  SETUP_MANAGER1_PASSWORD: PASSWORDS.first,
  SETUP_MANAGER2_NAME: "Luis Pérez",
  SETUP_MANAGER2_EMAIL: "luis@ejemplo.es",
  SETUP_MANAGER2_PASSWORD: PASSWORDS.second,
};

interface Run {
  code: number | null;
  stdout: string;
  stderr: string;
}

function environment(vars: Record<string, string | undefined>): NodeJS.ProcessEnv {
  const keep = ["PATH", "Path", "SystemRoot", "SYSTEMROOT", "TEMP", "TMP", "HOME", "USERPROFILE"];
  const base = Object.fromEntries(keep.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
  return { ...base, ...vars };
}

function runSetup(vars: Record<string, string | undefined>, args: string[] = []): Promise<Run> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", "setup.ts", ...args], {
      cwd: BACKEND_DIR,
      env: environment(vars),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`setup.ts no terminó.\nstdout: ${stdout}\nstderr: ${stderr}`));
    }, TIMEOUT_MS - 2_000);
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolvePromise({ code, stdout, stderr });
    });
  });
}

const output = (run: Run) => run.stdout + run.stderr;

describe("Comando de instalación: datos no válidos", { timeout: TIMEOUT_MS }, () => {
  it("Falta una variable: sale con 1 y nombra el correo del segundo responsable", async () => {
    const run = await runSetup({ DATABASE_URL: VALID_URL, ...MANAGERS, SETUP_MANAGER2_EMAIL: undefined });

    expect(run.code).toBe(1);
    expect(run.stderr).toContain("SETUP_MANAGER2_EMAIL");
    expect(output(run)).not.toContain(PASSWORDS.first);
    expect(output(run)).not.toContain(PASSWORDS.second);
  });

  it("Contraseña temporal demasiado corta: sale con 1, nombra la variable y no muestra la contraseña", async () => {
    const run = await runSetup({ DATABASE_URL: VALID_URL, ...MANAGERS, SETUP_MANAGER1_PASSWORD: "corta-123" });

    expect(run.code).toBe(1);
    expect(run.stderr).toContain("SETUP_MANAGER1_PASSWORD");
    expect(run.stderr).toContain("12");
    expect(output(run)).not.toContain("corta-123");
    expect(output(run)).not.toContain(PASSWORDS.second);
  });

  it("Mes de inicio con otra forma: sale con 1 y nombra SETUP_START_MONTH", async () => {
    const run = await runSetup({ DATABASE_URL: VALID_URL, ...MANAGERS, SETUP_START_MONTH: "diciembre" });

    expect(run.code).toBe(1);
    expect(run.stderr).toContain("SETUP_START_MONTH");
  });

  it("sin DATABASE_URL: sale con 1 y la nombra", async () => {
    const run = await runSetup({ ...MANAGERS });

    expect(run.code).toBe(1);
    expect(run.stderr).toContain("DATABASE_URL");
  });

  it("si la base de datos no responde: sale con 1 sin mostrar ninguna contraseña ni la cadena de conexión", async () => {
    const run = await runSetup({ DATABASE_URL: CLOSED_PORT_URL, ...MANAGERS });

    expect(run.code).toBe(1);
    expect(run.stderr).toContain("No se ha podido completar la instalación");
    expect(output(run)).not.toContain(PASSWORDS.first);
    expect(output(run)).not.toContain(PASSWORDS.second);
    expect(output(run)).not.toContain("expense:ejemplo");
  });
});

describe("Comando de instalación: modo --check", { timeout: TIMEOUT_MS }, () => {
  it("no necesita las variables SETUP_*: sin base de datos que responda, sale con 1 (no ha podido comprobarlo)", async () => {
    const run = await runSetup({ DATABASE_URL: CLOSED_PORT_URL }, ["--check"]);

    expect(run.code).toBe(1);
    expect(run.stderr).toContain("No se ha podido comprobar si la instalación está hecha");
    expect(run.stderr).not.toContain("SETUP_");
  });

  it("sin DATABASE_URL: sale con 1", async () => {
    const run = await runSetup({}, ["--check"]);

    expect(run.code).toBe(1);
    expect(run.stderr).toContain("DATABASE_URL");
  });
});
