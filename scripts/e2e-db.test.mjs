import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  MESSAGES,
  createSql,
  databaseName,
  databaseUrl,
  down,
  dropSql,
  fileStore,
  newState,
  runScript,
  setupEnv,
  summary,
  up,
} from "./e2e-db.mjs";

const NOW = new Date("2026-12-09T10:11:12.345Z");
const NPM = ["node", "npm-cli.js"];
let counter = 0;
const secret = (bytes = 12) => `${String(++counter).padStart(2, "0")}`.padEnd(bytes * 2, "a");

function memoryStore(initial = null) {
  let state = initial;
  return {
    read: () => state,
    write: (s) => { state = s; },
    remove: () => { state = null; },
    get current() { return state; },
  };
}

/** Records every command; `codes` maps a label ("docker compose up", "npm db:migrate"…) to an exit code. */
function fakeRun(codes = {}) {
  const calls = [];
  const run = async (command, args, options = {}) => {
    const label = command === "docker" ? `docker ${args.slice(0, 2).join(" ")}` : `npm ${args.slice(2).join(" ")}`;
    calls.push({ label, command, args, options });
    return { code: codes[label] ?? 0 };
  };
  return { run, calls };
}

const deps = (overrides = {}) => ({
  root: "/repo",
  npm: NPM,
  exists: () => true,
  store: memoryStore(),
  log: () => {},
  now: NOW,
  secret,
  ...overrides,
});

test("the database name is a valid identifier with the UTC timestamp", () => {
  assert.equal(databaseName(NOW), "e2e_20261209101112");
  assert.match(databaseName(NOW), /^[a-z_][a-z0-9_]*$/);
});

test("the SQL creates and drops exactly that role and database", () => {
  assert.equal(
    createSql("e2e_1", "abc"),
    "CREATE ROLE e2e_1 LOGIN PASSWORD 'abc';\nCREATE DATABASE e2e_1 OWNER e2e_1;\n",
  );
  assert.equal(dropSql("e2e_1"), "DROP DATABASE IF EXISTS e2e_1 WITH (FORCE);\nDROP ROLE IF EXISTS e2e_1;\n");
});

test("the connection points to the local port and to the throwaway database", () => {
  assert.equal(databaseUrl("e2e_1", "abc"), "postgresql://e2e_1:abc@127.0.0.1:5432/e2e_1");
});

test("the managers get invented temporary passwords, different from each other", () => {
  const state = newState({ now: NOW, secret });
  const [one, two] = state.managers;
  assert.notEqual(one.temporaryPassword, two.temporaryPassword);
  assert.ok(one.temporaryPassword.length >= 12);
  assert.notEqual(one.email, two.email);
  const env = setupEnv(state);
  assert.equal(env.DATABASE_URL, state.databaseUrl);
  assert.equal(env.SETUP_MANAGER1_PASSWORD, one.temporaryPassword);
  assert.equal(env.SETUP_MANAGER2_EMAIL, two.email);
});

test("up: database, role, migrations and installation, in that order, all on the throwaway database", async () => {
  const store = memoryStore();
  const { run, calls } = fakeRun();
  const result = await up(deps({ store, run }));

  assert.equal(result.ok, true);
  assert.deepEqual(
    calls.map((c) => c.label),
    ["docker compose up", "docker compose exec", "npm db:generate", "npm db:migrate", "npm setup"],
  );
  const state = store.current;
  assert.equal(state.database, "e2e_20261209101112");
  assert.match(calls[1].options.input, new RegExp(`CREATE DATABASE ${state.database} OWNER ${state.database}`));
  assert.equal(calls[3].options.env.DATABASE_URL, state.databaseUrl);
  assert.equal(calls[4].options.env.DATABASE_URL, state.databaseUrl);
  assert.equal(calls[4].options.env.SETUP_MANAGER1_EMAIL, state.managers[0].email);
});

test("up never reads .env: it only checks that compose has one", async () => {
  const { run, calls } = fakeRun();
  const result = await up(deps({ run, exists: () => false }));
  assert.deepEqual(result, { ok: false, message: MESSAGES.noEnv });
  assert.equal(calls.length, 0);
});

test("up refuses when a throwaway database already exists", async () => {
  const { run, calls } = fakeRun();
  const result = await up(deps({ run, store: memoryStore({ database: "e2e_old" }) }));
  assert.equal(result.ok, false);
  assert.match(result.message, /e2e_old/);
  assert.equal(calls.length, 0);
});

test("up keeps the state when a step after creating the database fails, so down can clean up", async () => {
  const store = memoryStore();
  const { run } = fakeRun({ "npm db:migrate": 1 });
  const result = await up(deps({ store, run }));
  assert.equal(result.ok, false);
  assert.match(result.message, /npm run e2e:db -- down/);
  assert.ok(store.current);
});

test("up saves nothing if the database could not be created", async () => {
  const store = memoryStore();
  const { run } = fakeRun({ "docker compose exec": 1 });
  const result = await up(deps({ store, run }));
  assert.deepEqual(result, { ok: false, message: MESSAGES.createFailed });
  assert.equal(store.current, null);
});

test("run passes the throwaway connection to the npm script and returns its exit code", async () => {
  const state = newState({ now: NOW, secret });
  const { run, calls } = fakeRun({ "npm dev": 7 });
  const result = await runScript({ args: ["dev"], npm: NPM, run, store: memoryStore(state) });
  assert.deepEqual(result, { ok: true, code: 7 });
  assert.equal(calls[0].options.env.DATABASE_URL, state.databaseUrl);
});

test("run without a throwaway database or without a script says what to do", async () => {
  const { run } = fakeRun();
  assert.deepEqual(await runScript({ args: ["dev"], npm: NPM, run, store: memoryStore() }), {
    ok: false,
    message: MESSAGES.notUp,
  });
  assert.deepEqual(await runScript({ args: [], npm: NPM, run, store: memoryStore({ database: "x" }) }), {
    ok: false,
    message: MESSAGES.noScript,
  });
});

test("down drops the database and the role, then forgets them", async () => {
  const store = memoryStore({ database: "e2e_1" });
  const { run, calls } = fakeRun();
  assert.deepEqual(await down({ run, store, log: () => {} }), { ok: true });
  assert.equal(calls[0].options.input, dropSql("e2e_1"));
  assert.equal(store.current, null);
});

test("down keeps the state if the drop fails, and does nothing without a database", async () => {
  const store = memoryStore({ database: "e2e_1" });
  const failing = fakeRun({ "docker compose exec": 1 });
  assert.deepEqual(await down({ run: failing.run, store, log: () => {} }), { ok: false, message: MESSAGES.dropFailed });
  assert.ok(store.current);

  const none = fakeRun();
  assert.deepEqual(await down({ run: none.run, store: memoryStore(), log: () => {} }), { ok: true });
  assert.equal(none.calls.length, 0);
});

test("the summary lists both managers with their temporary passwords and how to clean up", () => {
  const state = newState({ now: NOW, secret });
  const text = summary(state).join("\n");
  for (const m of state.managers) assert.match(text, new RegExp(`${m.email}>: ${m.temporaryPassword}`));
  assert.match(text, /npm run e2e:db -- down/);
});

test("the file store leaves no empty .e2e folder behind after remove", () => {
  const root = mkdtempSync(join(tmpdir(), "e2e-store-"));
  try {
    const store = fileStore(root);
    store.write({ database: "e2e_1" });
    assert.deepEqual(store.read(), { database: "e2e_1" });
    store.remove();
    assert.equal(store.read(), null);
    assert.equal(existsSync(join(root, ".e2e")), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the file store keeps .e2e if something else is still in it", () => {
  const root = mkdtempSync(join(tmpdir(), "e2e-store-"));
  try {
    const store = fileStore(root);
    store.write({ database: "e2e_1" });
    writeFileSync(join(root, ".e2e", "notes.txt"), "keep me");
    store.remove();
    assert.equal(store.read(), null);
    assert.equal(existsSync(join(root, ".e2e", "notes.txt")), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the summary says the installation's notice about .env does not apply here", () => {
  const text = summary(newState({ now: NOW, secret })).join("\n");
  assert.match(text, /Ignora el aviso de la instalación/);
  assert.match(text, /\.e2e\/state\.json/);
});
