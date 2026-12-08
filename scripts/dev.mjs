// `npm run dev`: the whole development environment with one command (D-54).
//
//   1. .env exists at the root (checked, never read: the tools read it)
//   2. Docker is installed and running
//   3. the database is up and healthy: `docker compose up -d --wait db`
//      waits on the healthcheck of docker-compose.yml, not a fixed time
//   4. the Prisma client is generated
//   5. pending migrations are applied with `prisma migrate deploy` (db:migrate):
//      it applies what exists and never generates a migration
//   6. pre-start notices: if no account exists yet (`npm run setup -- --check`
//      exits with 3), a notice explains how to do the installation. It warns
//      and goes on; it never runs the installation (D-61)
//   7. the API (tsx watch) and the interface (Vite) start in parallel, with hot
//      reload, every output line prefixed with [api] or [web]. One Ctrl+C stops
//      both; if one stops on its own, the other is stopped too.
//
// Only Node built-in modules: no concurrently or similar. docker-compose.yml
// still runs only the database (openspec/config.yaml).
//
// Usage: npm run dev

import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// What people read is in Spanish (AGENTS.md).
export const MESSAGES = {
  noNpm: "Ejecuta este script con `npm run dev` desde la raíz del repositorio.",
  noEnv:
    "Falta el archivo .env en la raíz del repositorio. Créalo a partir de .env.example " +
    "(cp .env.example .env) y cambia la contraseña. npm run dev no lo crea ni lo lee.",
  noDocker: "No se encuentra Docker. Instala Docker Desktop (con docker compose) y vuelve a ejecutar npm run dev.",
  dockerDown: "Docker no está arrancado. Arranca Docker Desktop y vuelve a ejecutar npm run dev.",
  dbUnhealthy:
    "La base de datos no ha llegado a estar sana (healthcheck de docker-compose.yml). " +
    "Revisa el error de arriba y `docker compose logs db`.",
  generateFailed: "No se ha podido generar el cliente de Prisma (npm run db:generate). Revisa el error de arriba.",
  migrateFailed:
    "Ha fallado una migración (prisma migrate deploy). Revisa el error de arriba. " +
    "npm run dev solo aplica las migraciones que existen; no crea ninguna.",
  installPending:
    "La instalación está pendiente: todavía no hay ninguna cuenta. Para crear los dos primeros " +
    "responsables, define las variables SETUP_* en tu .env (míralas en .env.example) y ejecuta " +
    "npm run setup en otra terminal. npm run dev no la hace por ti.",
  installCheckFailed:
    "No se ha podido comprobar si la instalación está hecha (npm run setup -- --check). Sigo arrancando.",
};

// Exit codes of `npm run setup -- --check` (src/backend/setup.ts).
const SETUP_CHECK_DONE = 0;
const SETUP_CHECK_PENDING = 3;

const fail = (message) => ({ ok: false, message });

/**
 * Steps 1 to 6. `run(command, args, options)` resolves to { code, error? }.
 * Returns { ok: true, notices } or { ok: false, message } at the first failing
 * step. Step 6 never fails: it only adds notices.
 */
export async function prepare({ root, npm, exists, run, log }) {
  if (!exists(resolve(root, ".env"))) return fail(MESSAGES.noEnv);

  log("Comprobando Docker…");
  const docker = await run("docker", ["info"], { quiet: true });
  if (docker.error?.code === "ENOENT") return fail(MESSAGES.noDocker);
  if (docker.code !== 0) return fail(MESSAGES.dockerDown);

  log("Levantando la base de datos y esperando a que esté sana…");
  if ((await run("docker", ["compose", "up", "-d", "--wait", "db"])).code !== 0) return fail(MESSAGES.dbUnhealthy);

  log("Generando el cliente de Prisma…");
  if ((await run(npm[0], [...npm.slice(1), "run", "db:generate"])).code !== 0) return fail(MESSAGES.generateFailed);

  log("Aplicando las migraciones pendientes…");
  if ((await run(npm[0], [...npm.slice(1), "run", "db:migrate"])).code !== 0) return fail(MESSAGES.migrateFailed);

  log("Comprobando si la instalación está hecha…");
  return { ok: true, notices: await installationNotice({ npm, run }) };
}

/**
 * Step 6: whether the installation (the two first managers) is still pending.
 * Runs only the check mode of the installation command, with its output
 * hidden; it never runs the installation itself (D-61).
 */
export async function installationNotice({ npm, run }) {
  const { code } = await run(npm[0], [...npm.slice(1), "run", "setup", "--", "--check"], { quiet: true });
  if (code === SETUP_CHECK_DONE) return [];
  if (code === SETUP_CHECK_PENDING) return [MESSAGES.installPending];
  return [MESSAGES.installCheckFailed];
}

/** Writes `prefix + line` for every complete line; flush() writes the rest. */
export function createLinePrefixer(prefix, write) {
  let pending = "";
  return {
    push(chunk) {
      pending += chunk.toString();
      const lines = pending.split("\n");
      pending = lines.pop();
      for (const line of lines) write(`${prefix}${line}\n`);
    },
    flush() {
      if (pending) write(`${prefix}${pending}\n`);
      pending = "";
    },
  };
}

/**
 * Step 7. Starts every service in parallel and returns { stop, done }.
 * `done` resolves to 0 when stop() was called (Ctrl+C), or 1 when a service
 * stopped on its own, once every service has exited.
 */
export function startServices(services, { spawn: spawnService, killTree, write }) {
  let stopping = false;
  let exitCode = 0;
  let resolveDone;
  const done = new Promise((r) => { resolveDone = r; });
  const running = new Set();

  const stopOthers = () => {
    for (const child of running) killTree(child);
  };

  for (const service of services) {
    const child = spawnService(service.command, service.args);
    running.add(child);
    const out = createLinePrefixer(`[${service.name}] `, write);
    const err = createLinePrefixer(`[${service.name}] `, write);
    child.stdout?.on("data", (d) => out.push(d));
    child.stderr?.on("data", (d) => err.push(d));

    let exited = false;
    const onExit = (code, signal) => {
      if (exited) return;
      exited = true;
      out.flush();
      err.flush();
      running.delete(child);
      if (!stopping) {
        stopping = true;
        exitCode = 1;
        write(`[dev] ${service.label} se ha parado (${code ?? signal}). Paro también lo demás.\n`);
        stopOthers();
      }
      if (running.size === 0) resolveDone(exitCode);
    };
    child.on("exit", onExit);
    child.on("error", (error) => {
      write(`[dev] No se ha podido arrancar ${service.label}: ${error.message}\n`);
      onExit(null, "error");
    });
  }

  return {
    done,
    stop() {
      if (stopping) return;
      stopping = true;
      write("[dev] Parando la API y la interfaz…\n");
      stopOthers();
    },
  };
}

// Real implementations, used only when the script runs.

function runCommand(root) {
  return (command, args, { quiet = false } = {}) =>
    new Promise((resolveRun) => {
      const child = spawn(command, args, { cwd: root, stdio: quiet ? "ignore" : "inherit" });
      child.on("error", (error) => resolveRun({ code: null, error }));
      child.on("close", (code) => resolveRun({ code }));
    });
}

function spawnServiceProcess(root) {
  return (command, args) =>
    spawn(command, args, {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      // Own process group on Linux and macOS, so the whole tree can be killed.
      detached: process.platform !== "win32",
      // The output goes through a pipe, so the tools would drop their colours.
      // Keep them on a terminal; any FORCE_COLOR value turns them on, so leave
      // it unset otherwise.
      env: process.stdout.isTTY ? { ...process.env, FORCE_COLOR: "1" } : process.env,
    });
}

function killProcessTree(child) {
  if (!child.pid) return;
  if (process.platform === "win32") {
    // npm, then tsx or Vite, then node: /T kills the whole tree.
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // Already gone.
    }
  }
}

async function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const log = (message) => process.stdout.write(`[dev] ${message}\n`);
  const npmCli = process.env.npm_execpath;
  if (!npmCli) {
    process.stderr.write(`[dev] ${MESSAGES.noNpm}\n`);
    return 1;
  }
  const npm = [process.execPath, npmCli];

  const ready = await prepare({ root, npm, exists: existsSync, run: runCommand(root), log });
  if (!ready.ok) {
    process.stderr.write(`[dev] ${ready.message}\n`);
    return 1;
  }
  for (const notice of ready.notices) log(notice);

  log("Arrancando la API y la interfaz (Ctrl+C para parar las dos)…");
  const services = startServices(
    [
      { name: "api", label: "La API", command: npm[0], args: [npmCli, "run", "dev", "-w", "src/backend"] },
      { name: "web", label: "La interfaz", command: npm[0], args: [npmCli, "run", "dev", "-w", "src/frontend"] },
    ],
    { spawn: spawnServiceProcess(root), killTree: killProcessTree, write: (s) => process.stdout.write(s) },
  );
  process.on("SIGINT", () => services.stop());
  process.on("SIGTERM", () => services.stop());
  return services.done;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main();
}
