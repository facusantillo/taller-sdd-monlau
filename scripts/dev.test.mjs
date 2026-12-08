// Tests for `npm run dev` (D-54). Run with: npm run test:harness
//
// The steps run against fake commands and fake processes, so the tests need
// neither Docker nor a database: what is checked is the order, the commands,
// the messages and how the two services are started and stopped.

import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { prepare, createLinePrefixer, startServices, installationNotice, MESSAGES } from "./dev.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const NPM = ["node", "npm-cli.js"];

/** A fake `run`: records every call and answers from a table of results. */
function fakeRun(results = {}) {
  const calls = [];
  const run = async (command, args) => {
    const line = [command, ...args].join(" ");
    calls.push(line);
    for (const [prefix, result] of Object.entries(results)) {
      if (line.startsWith(prefix)) return result;
    }
    return { code: 0 };
  };
  return { run, calls };
}

const envExists = (path) => path === resolve(root, ".env");
const noEnv = () => false;

async function prep(overrides = {}) {
  const { run, calls } = fakeRun(overrides.results);
  const result = await prepare({ root, npm: NPM, exists: overrides.exists ?? envExists, run, log: () => {} });
  return { result, calls };
}

test("without .env it stops before calling Docker, naming .env and .env.example", async () => {
  const { result, calls } = await prep({ exists: noEnv });
  assert.equal(result.ok, false);
  assert.equal(result.message, MESSAGES.noEnv);
  assert.match(result.message, /\.env\b/);
  assert.match(result.message, /\.env\.example/);
  assert.deepEqual(calls, []);
});

test("dev.mjs never reads .env: it only checks that it exists", () => {
  const source = readFileSync(resolve(root, "scripts/dev.mjs"), "utf8");
  assert.doesNotMatch(source, /readFile|createReadStream|loadEnvFile/);
});

test("Docker not installed and Docker not running give different messages", async () => {
  const missing = await prep({ results: { "docker info": { code: null, error: Object.assign(new Error("spawn docker ENOENT"), { code: "ENOENT" }) } } });
  assert.equal(missing.result.message, MESSAGES.noDocker);
  const down = await prep({ results: { "docker info": { code: 1 } } });
  assert.equal(down.result.message, MESSAGES.dockerDown);
  assert.deepEqual(down.calls, ["docker info"]);
});

test("the database comes up with --wait on its healthcheck, never a fixed sleep", async () => {
  const { result, calls } = await prep();
  assert.equal(result.ok, true);
  assert.ok(calls.includes("docker compose up -d --wait db"));
  assert.ok(!calls.some((c) => /sleep|timeout|wait-timeout/.test(c.replace("--wait db", ""))));
});

test("if the database does not become healthy, nothing else runs", async () => {
  const { result, calls } = await prep({ results: { "docker compose up": { code: 1 } } });
  assert.equal(result.message, MESSAGES.dbUnhealthy);
  assert.match(result.message, /healthcheck/);
  assert.match(result.message, /docker compose logs db/);
  assert.equal(calls.at(-1), "docker compose up -d --wait db");
});

test("the steps run in order: .env, Docker, database, Prisma client, migrations, installation check", async () => {
  const { calls } = await prep();
  assert.deepEqual(calls, [
    "docker info",
    "docker compose up -d --wait db",
    "node npm-cli.js run db:generate",
    "node npm-cli.js run db:migrate",
    "node npm-cli.js run setup -- --check",
  ]);
});

// Step 6: pending installation notice (D-61). It warns, never installs.

const CHECK = "node npm-cli.js run setup -- --check";

test("Instalación pendiente: exit 3 gives the notice naming npm run setup and the SETUP_ variables, and dev goes on", async () => {
  const { result } = await prep({ results: { [CHECK]: { code: 3 } } });
  assert.equal(result.ok, true);
  assert.deepEqual(result.notices, [MESSAGES.installPending]);
  assert.match(MESSAGES.installPending, /npm run setup/);
  assert.match(MESSAGES.installPending, /SETUP_/);
  assert.match(MESSAGES.installPending, /\.env\.example/);
});

test("Instalación hecha: exit 0 gives no notice", async () => {
  const { result } = await prep({ results: { [CHECK]: { code: 0 } } });
  assert.equal(result.ok, true);
  assert.deepEqual(result.notices, []);
});

test("No se puede comprobar: any other exit gives the check-failed notice, and dev goes on", async () => {
  for (const failure of [{ code: 1 }, { code: null, error: new Error("spawn failed") }]) {
    const { result } = await prep({ results: { [CHECK]: failure } });
    assert.equal(result.ok, true);
    assert.deepEqual(result.notices, [MESSAGES.installCheckFailed]);
  }
  assert.match(MESSAGES.installCheckFailed, /No se ha podido comprobar/);
});

test("dev only checks the installation: it never runs npm run setup without --check", async () => {
  for (const code of [0, 1, 3]) {
    const { calls } = await prep({ results: { [CHECK]: { code } } });
    const setupCalls = calls.filter((c) => c.includes("run setup"));
    assert.deepEqual(setupCalls, [CHECK]);
  }
  const source = readFileSync(resolve(root, "scripts/dev.mjs"), "utf8");
  assert.doesNotMatch(source, /"run", "setup"(?!, "--", "--check")/);
});

test("the installation check runs quietly, with its own output hidden", async () => {
  const seen = [];
  const run = async (command, args, options) => {
    seen.push({ line: [command, ...args].join(" "), options });
    return { code: 0 };
  };
  const notices = await installationNotice({ npm: NPM, run });
  assert.deepEqual(notices, []);
  assert.deepEqual(seen, [{ line: CHECK, options: { quiet: true } }]);
});

test("if a migration fails, the installation is not checked", async () => {
  const { calls } = await prep({ results: { "node npm-cli.js run db:migrate": { code: 1 } } });
  assert.ok(!calls.includes(CHECK));
});

test("a failed migration stops with a clear message", async () => {
  const { result } = await prep({ results: { "node npm-cli.js run db:migrate": { code: 1 } } });
  assert.equal(result.ok, false);
  assert.equal(result.message, MESSAGES.migrateFailed);
  assert.match(result.message, /migrate deploy/);
});

test("migrations are applied with prisma migrate deploy, never migrate dev", () => {
  const backend = JSON.parse(readFileSync(resolve(root, "src/backend/package.json"), "utf8"));
  assert.equal(backend.scripts["db:migrate"], "prisma migrate deploy");
  const source = readFileSync(resolve(root, "scripts/dev.mjs"), "utf8");
  assert.doesNotMatch(source, /db:migrate:dev|migrate dev/);
});

test("the line prefixer marks every line, also lines split across chunks", () => {
  let out = "";
  const p = createLinePrefixer("[api] ", (s) => { out += s; });
  p.push("Servidor escu");
  p.push("chando\nlínea dos\nmedia");
  p.push(" línea\n");
  p.push("sin salto final");
  p.flush();
  assert.equal(out, "[api] Servidor escuchando\n[api] línea dos\n[api] media línea\n[api] sin salto final\n");
});

/** A fake child process. */
function fakeChild(pid) {
  const child = new EventEmitter();
  child.pid = pid;
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  return child;
}

function fakeServices() {
  const children = [];
  const killed = [];
  let out = "";
  const handle = startServices(
    [
      { name: "api", label: "La API", command: "node", args: ["npm-cli.js", "run", "dev", "-w", "src/backend"] },
      { name: "web", label: "La interfaz", command: "node", args: ["npm-cli.js", "run", "dev", "-w", "src/frontend"] },
    ],
    {
      spawn: (command, args) => {
        const child = fakeChild(100 + children.length);
        child.args = args;
        children.push(child);
        return child;
      },
      killTree: (child) => {
        killed.push(child.pid);
        setImmediate(() => child.emit("exit", null, "SIGTERM"));
      },
      write: (s) => { out += s; },
    },
  );
  return { handle, children, killed, output: () => out };
}

test("starts the API and the interface in parallel, each line with its prefix", () => {
  const { children, output } = fakeServices();
  assert.equal(children.length, 2);
  assert.deepEqual(children[0].args.slice(-2), ["-w", "src/backend"]);
  assert.deepEqual(children[1].args.slice(-2), ["-w", "src/frontend"]);
  children[0].stdout.emit("data", Buffer.from("Servidor escuchando en el puerto 3000\n"));
  children[1].stderr.emit("data", Buffer.from("VITE ready\n"));
  assert.match(output(), /^\[api\] Servidor escuchando en el puerto 3000$/m);
  assert.match(output(), /^\[web\] VITE ready$/m);
});

test("if one service stops on its own, the other is stopped and the exit code is not zero", async () => {
  const { handle, children, killed, output } = fakeServices();
  children[0].emit("exit", 1, null);
  assert.equal(await handle.done, 1);
  assert.deepEqual(killed, [101]);
  assert.match(output(), /La API se ha parado/);
});

test("Ctrl+C (stop) stops both services and exits with 0", async () => {
  const { handle, killed } = fakeServices();
  handle.stop();
  handle.stop();
  assert.equal(await handle.done, 0);
  assert.deepEqual(killed.sort(), [100, 101]);
});

test("dev.mjs only imports Node built-in modules", () => {
  const source = readFileSync(resolve(root, "scripts/dev.mjs"), "utf8");
  const imports = [...source.matchAll(/^import\s[^"']*["']([^"']+)["']/gm)].map((m) => m[1]);
  assert.ok(imports.length > 0);
  for (const specifier of imports) assert.match(specifier, /^node:/, specifier);
});

test("package.json runs dev through scripts/dev.mjs", () => {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
  assert.equal(pkg.scripts.dev, "node scripts/dev.mjs");
});

test("docker-compose.yml still declares only the database service", () => {
  const compose = readFileSync(resolve(root, "docker-compose.yml"), "utf8");
  const services = compose.split(/^services:\s*$/m)[1].split(/^\S/m)[0];
  const names = [...services.matchAll(/^ {2}([\w-]+):/gm)].map((m) => m[1]);
  assert.deepEqual(names, ["db"]);
});

test("run without npm, it asks for npm run dev and exits with 1", () => {
  const env = { ...process.env };
  delete env.npm_execpath;
  const r = spawnSync(process.execPath, [resolve(root, "scripts/dev.mjs")], { env, encoding: "utf8", timeout: 10000 });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /npm run dev/);
});
