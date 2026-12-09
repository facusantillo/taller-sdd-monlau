// `npm run e2e:db`: a throwaway database for end-to-end checks of the running
// app, with accounts whose passwords nobody had to type (FAIL-0006, FAIL-0008).
//
//   npm run e2e:db -- up            create it, migrate it and install it
//   npm run e2e:db -- run <script>  run an npm script against it (dev, start,
//                                   setup -- --check…)
//   npm run e2e:db -- down          drop it
//
// `up` creates a role and a database named e2e_<timestamp> inside the local
// PostgreSQL container (docker-compose.yml), through psql on the container's
// own socket: it never reads .env, and the person's data is never touched.
// Then it applies the migrations and runs the installation with two managers
// whose temporary passwords are random. The connection and those passwords
// are printed and kept in .e2e/state.json (ignored by git) until `down`.
//
// The tools give a variable already in the environment priority over .env
// (Node's --env-file, Prisma's loadEnvFile), so passing DATABASE_URL and the
// SETUP_* variables to the child process is enough to point it here.
//
// Only one throwaway database at a time. Only Node built-in modules.

import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const STATE_FILE = ".e2e/state.json";

// What people read is in Spanish (AGENTS.md).
export const MESSAGES = {
  usage:
    "Uso: npm run e2e:db -- up | npm run e2e:db -- run <script> [argumentos] | npm run e2e:db -- down",
  noNpm: "Ejecuta este script con `npm run e2e:db -- …` desde la raíz del repositorio.",
  noEnv:
    "Falta el archivo .env en la raíz: docker compose lo necesita para levantar la base de datos local. " +
    "Créalo a partir de .env.example. npm run e2e:db no lo lee.",
  alreadyUp: (name) =>
    `Ya hay una base de prueba (${name}). Úsala con npm run e2e:db -- run <script> o bórrala con npm run e2e:db -- down.`,
  notUp: "No hay ninguna base de prueba. Créala con npm run e2e:db -- up.",
  nothingToDrop: "No hay ninguna base de prueba que borrar.",
  dbUnhealthy: "La base de datos local no ha llegado a estar sana. Revisa el error de arriba y `docker compose logs db`.",
  createFailed: "No se han podido crear el rol y la base de prueba. Revisa el error de arriba.",
  stepFailed: (step) =>
    `Ha fallado ${step}. Revisa el error de arriba. La base de prueba existe: bórrala con npm run e2e:db -- down.`,
  dropFailed:
    "No se ha podido borrar la base de prueba. Revisa el error de arriba; el estado sigue en .e2e/state.json para reintentarlo.",
  noScript: "Falta el script de npm: npm run e2e:db -- run dev (o start, setup -- --check…).",
};

// psql inside the container, on its own socket, as the container's superuser.
// The variables are expanded by the container's shell: nothing is read here.
const PSQL = ["compose", "exec", "-T", "db", "sh", "-c", 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"'];

const fail = (message) => ({ ok: false, message });

/** e2e_YYYYMMDDHHMMSS (UTC): a valid unquoted PostgreSQL identifier. */
export function databaseName(now) {
  return `e2e_${now.toISOString().replace(/\D/g, "").slice(0, 14)}`;
}

/** Hexadecimal, so it never needs quoting in SQL or in a URL. */
export function randomSecret(bytes = 12) {
  return randomBytes(bytes).toString("hex");
}

export function createSql(name, password) {
  return `CREATE ROLE ${name} LOGIN PASSWORD '${password}';\nCREATE DATABASE ${name} OWNER ${name};\n`;
}

export function dropSql(name) {
  return `DROP DATABASE IF EXISTS ${name} WITH (FORCE);\nDROP ROLE IF EXISTS ${name};\n`;
}

/** The port docker-compose.yml publishes, only on this machine. */
export function databaseUrl(name, password) {
  return `postgresql://${name}:${password}@127.0.0.1:5432/${name}`;
}

export function newState({ now, secret }) {
  const name = databaseName(now);
  return {
    database: name,
    databaseUrl: databaseUrl(name, secret()),
    createdAt: now.toISOString(),
    managers: [
      { name: "Responsable Prueba Uno", email: "responsable.uno@e2e.test", temporaryPassword: `Temporal-${secret(6)}` },
      { name: "Responsable Prueba Dos", email: "responsable.dos@e2e.test", temporaryPassword: `Temporal-${secret(6)}` },
    ],
  };
}

/** Variables for the installation; they win over the same ones in .env. */
export function setupEnv(state) {
  const [one, two] = state.managers;
  return {
    DATABASE_URL: state.databaseUrl,
    SETUP_MANAGER1_NAME: one.name,
    SETUP_MANAGER1_EMAIL: one.email,
    SETUP_MANAGER1_PASSWORD: one.temporaryPassword,
    SETUP_MANAGER2_NAME: two.name,
    SETUP_MANAGER2_EMAIL: two.email,
    SETUP_MANAGER2_PASSWORD: two.temporaryPassword,
  };
}

export function summary(state) {
  return [
    `Base de prueba ${state.database} lista (estado en ${STATE_FILE}).`,
    "Responsables, con contraseña temporal (inventadas: úsalas solo aquí):",
    ...state.managers.map((m) => `  - ${m.name} <${m.email}>: ${m.temporaryPassword}`),
    `Ignora el aviso de la instalación sobre borrar las contraseñas del .env: estas nunca han estado allí, solo en ${STATE_FILE}.`,
    "Arranca la aplicación contra ella con npm run e2e:db -- run dev (o run start).",
    "Al terminar, bórrala con npm run e2e:db -- down.",
  ];
}

/**
 * Creates, migrates and installs the throwaway database.
 * `run(command, args, { env, input })` resolves to { code }.
 * The state is saved right after the database exists, so `down` can always
 * clean up, even if a later step fails.
 */
export async function up({ root, npm, exists, run, store, log, now, secret }) {
  const current = store.read();
  if (current) return fail(MESSAGES.alreadyUp(current.database));
  if (!exists(resolve(root, ".env"))) return fail(MESSAGES.noEnv);

  log("Levantando la base de datos local y esperando a que esté sana…");
  if ((await run("docker", ["compose", "up", "-d", "--wait", "db"])).code !== 0) return fail(MESSAGES.dbUnhealthy);

  const state = newState({ now, secret });
  const password = new URL(state.databaseUrl).password;
  log(`Creando el rol y la base ${state.database}…`);
  if ((await run("docker", PSQL, { input: createSql(state.database, password) })).code !== 0) {
    return fail(MESSAGES.createFailed);
  }
  store.write(state);

  const npmRun = (args, env) => run(npm[0], [...npm.slice(1), "run", ...args], { env });
  log("Generando el cliente de Prisma…");
  if ((await npmRun(["db:generate"], {})).code !== 0) return fail(MESSAGES.stepFailed("la generación del cliente de Prisma"));
  log("Aplicando las migraciones…");
  if ((await npmRun(["db:migrate"], { DATABASE_URL: state.databaseUrl })).code !== 0) {
    return fail(MESSAGES.stepFailed("una migración"));
  }
  log("Instalando con los dos responsables de prueba…");
  if ((await npmRun(["setup"], setupEnv(state))).code !== 0) return fail(MESSAGES.stepFailed("la instalación"));

  return { ok: true, state };
}

/** Runs `npm run <args…>` against the throwaway database. */
export async function runScript({ args, npm, run, store }) {
  const state = store.read();
  if (!state) return fail(MESSAGES.notUp);
  if (!args.length) return fail(MESSAGES.noScript);
  const { code } = await run(npm[0], [...npm.slice(1), "run", ...args], { env: { DATABASE_URL: state.databaseUrl } });
  return { ok: true, code: code ?? 1 };
}

/** Drops the throwaway database and its role, then forgets it. */
export async function down({ run, store, log }) {
  const state = store.read();
  if (!state) {
    log(MESSAGES.nothingToDrop);
    return { ok: true };
  }
  log(`Borrando la base y el rol ${state.database}…`);
  if ((await run("docker", PSQL, { input: dropSql(state.database) })).code !== 0) return fail(MESSAGES.dropFailed);
  store.remove();
  log("Base de prueba borrada.");
  return { ok: true };
}

// Real implementations, used only when the script runs.

function runCommand(root) {
  return (command, args, { env = {}, input } = {}) =>
    new Promise((resolveRun) => {
      const child = spawn(command, args, {
        cwd: root,
        env: { ...process.env, ...env },
        stdio: [input === undefined ? "inherit" : "pipe", "inherit", "inherit"],
      });
      child.on("error", (error) => resolveRun({ code: null, error }));
      child.on("close", (code) => resolveRun({ code }));
      if (input !== undefined) child.stdin.end(input);
    });
}

/** The state in .e2e/state.json. remove() also drops .e2e/ if it is left empty. */
export function fileStore(root) {
  const path = resolve(root, STATE_FILE);
  return {
    read: () => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null),
    write: (state) => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`);
    },
    remove: () => {
      rmSync(path, { force: true });
      try {
        rmdirSync(dirname(path));
      } catch {
        // Not empty (someone left something there) or already gone: keep it.
      }
    },
  };
}

async function main([command, ...rest]) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const log = (message) => process.stdout.write(`[e2e] ${message}\n`);
  const npmCli = process.env.npm_execpath;
  if (!npmCli) {
    process.stderr.write(`[e2e] ${MESSAGES.noNpm}\n`);
    return 1;
  }
  const deps = { root, npm: [process.execPath, npmCli], exists: existsSync, run: runCommand(root), store: fileStore(root), log };

  let result;
  if (command === "up") {
    result = await up({ ...deps, now: new Date(), secret: randomSecret });
    if (result.ok) for (const line of summary(result.state)) log(line);
  } else if (command === "run") {
    // Ctrl+C reaches the child too; wait for it to stop instead of leaving it behind.
    process.on("SIGINT", () => {});
    result = await runScript({ ...deps, args: rest });
    if (result.ok) return result.code;
  } else if (command === "down") {
    result = await down(deps);
  } else {
    process.stderr.write(`[e2e] ${MESSAGES.usage}\n`);
    return 1;
  }
  if (!result.ok) {
    process.stderr.write(`[e2e] ${result.message}\n`);
    return 1;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
