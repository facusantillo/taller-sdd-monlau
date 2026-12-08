import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// These tests start the real entry point (main.ts) as a separate process with a
// controlled environment: nothing is inherited from the developer's shell and
// no .env is loaded. Configuration is validated before any connection, so they
// need no database.

const BACKEND_DIR = fileURLToPath(new URL("../../", import.meta.url));
const VALID_URL = "postgresql://expense:ejemplo@127.0.0.1:5432/expense_tracker";
const TIMEOUT_MS = 30_000;

interface Run {
  code: number | null;
  stdout: string;
  stderr: string;
}

/** Minimal environment: only what Node needs to run on this OS, plus the variables under test. */
function environment(vars: Record<string, string>): NodeJS.ProcessEnv {
  const keep = ["PATH", "Path", "SystemRoot", "SYSTEMROOT", "TEMP", "TMP", "HOME", "USERPROFILE"];
  const base = Object.fromEntries(keep.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
  return { ...base, ...vars };
}

function start(vars: Record<string, string>) {
  return spawn(process.execPath, ["--import", "tsx", "main.ts"], {
    cwd: BACKEND_DIR,
    env: environment(vars),
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/** Runs main.ts until it exits on its own (it must, with an invalid configuration). */
function runToExit(vars: Record<string, string>): Promise<Run> {
  return new Promise((resolvePromise, reject) => {
    const child = start(vars);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`main.ts no terminó.\nstdout: ${stdout}\nstderr: ${stderr}`));
    }, TIMEOUT_MS - 2_000);
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolvePromise({ code, stdout, stderr });
    });
  });
}

/** Runs main.ts until it prints its startup line, then stops it. */
function runUntilListening(vars: Record<string, string>): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = start(vars);
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`main.ts no arrancó.\nstdout: ${stdout}\nstderr: ${stderr}`));
    }, TIMEOUT_MS - 2_000);
    child.stderr.on("data", (d) => (stderr += d));
    child.stdout.on("data", (d) => {
      stdout += d;
      const line = stdout.split("\n").find((l) => l.includes("Servidor escuchando"));
      if (line) {
        clearTimeout(timer);
        child.kill();
        resolvePromise(line);
      }
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`main.ts terminó con código ${code} antes de arrancar.\nstderr: ${stderr}`));
    });
  });
}

describe("Arranque: configuración no válida", { timeout: TIMEOUT_MS }, () => {
  it("Zona horaria no válida: no arranca, sale con código distinto de cero y nombra APP_TIMEZONE", async () => {
    const run = await runToExit({ DATABASE_URL: VALID_URL, APP_TIMEZONE: "Europa/Madriz" });

    expect(run.code).not.toBe(0);
    expect(run.stderr).toContain("APP_TIMEZONE");
    expect(run.stdout).not.toContain("Servidor escuchando");
  });

  it("Falta la cadena de conexión: no arranca y nombra DATABASE_URL", async () => {
    const run = await runToExit({});

    expect(run.code).not.toBe(0);
    expect(run.stderr).toContain("DATABASE_URL");
  });

  it("Valor mal formado sin revelar el secreto", async () => {
    const run = await runToExit({ DATABASE_URL: "clave-secreta-123" });

    expect(run.code).not.toBe(0);
    expect(run.stderr).toContain("DATABASE_URL");
    expect(run.stderr + run.stdout).not.toContain("clave-secreta-123");
  });

  it("Puerto no válido: no arranca y nombra PORT", async () => {
    const run = await runToExit({ DATABASE_URL: VALID_URL, PORT: "ochenta" });

    expect(run.code).not.toBe(0);
    expect(run.stderr).toContain("PORT");
  });
});

describe("Arranque: configuración válida", { timeout: TIMEOUT_MS }, () => {
  it("Sin zona horaria configurada: arranca e indica Europe/Madrid", async () => {
    const line = await runUntilListening({ DATABASE_URL: VALID_URL, PORT: "0" });

    expect(line).toMatch(/Servidor escuchando en el puerto \d+ \(zona horaria Europe\/Madrid\)/);
  });

  it("Zona horaria configurada: arranca e indica Atlantic/Canary", async () => {
    const line = await runUntilListening({ DATABASE_URL: VALID_URL, PORT: "0", APP_TIMEZONE: "Atlantic/Canary" });

    expect(line).toMatch(/zona horaria Atlantic\/Canary/);
  });

  it("el mensaje de arranque no muestra la cadena de conexión", async () => {
    const line = await runUntilListening({ DATABASE_URL: VALID_URL, PORT: "0" });

    expect(line).not.toContain("ejemplo");
    expect(line).not.toContain("postgresql://");
  });
});
