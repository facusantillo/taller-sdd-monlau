import { resolve } from "node:path";
import { z } from "zod";

/**
 * The only place that reads the environment (D-44). Pure: the environment and
 * the working directory come in, so it is tested without touching process.env.
 */
export interface Config {
  databaseUrl: string;
  port: number;
  /** IANA time zone of the installation (D-29). */
  timezone: string;
  nodeEnv: "development" | "test" | "production";
  /** Built interface to serve from the same origin (D-30), if any. */
  webDistDir: string | undefined;
}

/**
 * Invalid configuration. The message names each failing variable with a
 * reason and never includes a value: DATABASE_URL carries a password.
 */
export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Configuración no válida. Revisa estas variables de entorno:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "ConfigError";
  }
}

/**
 * Runs a configuration loader for an entry point (main.ts, setup.ts). On
 * ConfigError it writes the message, which names variables and never values,
 * and returns undefined so the caller exits with code 1.
 */
export function loadOrReport<T>(loader: () => T, report: (message: string) => void = console.error): T | undefined {
  try {
    return loader();
  } catch (err) {
    if (err instanceof ConfigError) {
      report(err.message);
      return undefined;
    }
    throw err;
  }
}

const DEFAULT_TIMEZONE = "Europe/Madrid";
const DEFAULT_PORT = 3000;

function isPostgresUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "postgres:" || protocol === "postgresql:";
  } catch {
    return false;
  }
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("es-ES", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// Every check carries its own message, so no Zod default text (or input) leaks.
const schema = z.object({
  DATABASE_URL: z
    .string({ error: "falta; es obligatoria." })
    .refine(isPostgresUrl, { error: "no es una URL de PostgreSQL (postgres:// o postgresql://)." }),
  PORT: z
    .string({ error: "debe ser un número de puerto entre 0 y 65535." })
    .regex(/^\d{1,5}$/, { error: "debe ser un número de puerto entre 0 y 65535." })
    .transform(Number)
    .refine((port) => port <= 65535, { error: "debe ser un número de puerto entre 0 y 65535." })
    .default(DEFAULT_PORT),
  APP_TIMEZONE: z
    .string({ error: "debe ser una zona horaria IANA, por ejemplo Europe/Madrid." })
    .refine(isTimeZone, { error: "no es una zona horaria IANA válida (por ejemplo, Europe/Madrid)." })
    .default(DEFAULT_TIMEZONE),
  NODE_ENV: z
    .enum(["development", "test", "production"], { error: "debe ser development, test o production." })
    .default("development"),
  WEB_DIST_DIR: z.string({ error: "debe ser la ruta de un directorio." }).optional(),
});

/** Validates the environment. `cwd` is the backend package folder, where npm runs its scripts. */
export function loadConfig(env: Record<string, string | undefined>, cwd: string = process.cwd()): Config {
  // An empty variable counts as not set.
  const defined = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== undefined && value !== ""));
  const parsed = schema.safeParse(defined);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${String(issue.path[0])}: ${issue.message}`);
    throw new ConfigError([...new Set(problems)]);
  }

  const { DATABASE_URL, PORT, APP_TIMEZONE, NODE_ENV, WEB_DIST_DIR } = parsed.data;
  const webDistDir = WEB_DIST_DIR ?? (NODE_ENV === "production" ? "../frontend/dist" : undefined);
  return {
    databaseUrl: DATABASE_URL,
    port: PORT,
    timezone: APP_TIMEZONE,
    nodeEnv: NODE_ENV,
    webDistDir: webDistDir === undefined ? undefined : resolve(cwd, webDistDir),
  };
}
