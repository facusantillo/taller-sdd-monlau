// Tests for the SDD gate. Run with: npm run test:harness

import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate, parseNameStatus } from "./sdd_gate.mjs";

const config = { productionPaths: ["backend/", "frontend/"], archiveDir: "openspec/changes/archive/" };
const ARCHIVE = "openspec/changes/archive/2026-12-08-export-csv/";

const SIGNED = "## 5. Firma\n- Firmado por: Ana García\n- Fecha: 2026-12-08\n- [x] Confirmo que he revisado la evidencia\n";
const UNSIGNED = "## 5. Firma\n- Firmado por: <!-- nombre -->\n- Fecha: <!-- AAAA-MM-DD -->\n- [ ] Confirmo que he revisado la evidencia\n";
const TASKS_DONE = "- [x] 1.1 Test\n- [x] [MANUAL] Validación registrada\n";
const TASKS_OPEN = "- [x] 1.1 Test\n- [ ] [MANUAL] Validación registrada\n";

const files = (map) => (path) => map[path] ?? null;

test("parses renames and plain statuses", () => {
  assert.deepEqual(parseNameStatus("M\tbackend/a.ts\nR100\topenspec/changes/x/tasks.md\topenspec/changes/archive/d-x/tasks.md\n"), [
    { status: "M", path: "backend/a.ts" },
    { status: "R", oldPath: "openspec/changes/x/tasks.md", path: "openspec/changes/archive/d-x/tasks.md" },
  ]);
});

test("passes a PR with no production code", () => {
  const r = evaluate([{ status: "M", path: "README.md" }], files({}), config);
  assert.deepEqual(r.violations, []);
});

test("fails production code without an archived change", () => {
  const r = evaluate([{ status: "M", path: "backend/src/export.ts" }], files({}), config);
  assert.equal(r.violations.length, 1);
  assert.match(r.violations[0], /without archiving an OpenSpec change/);
});

test("passes production code with a signed, complete archived change", () => {
  const r = evaluate(
    [
      { status: "A", path: "backend/src/export.ts" },
      { status: "R", oldPath: "openspec/changes/export-csv/tasks.md", path: `${ARCHIVE}tasks.md` },
      { status: "A", path: `${ARCHIVE}VALIDATION.md` },
    ],
    files({ [`${ARCHIVE}VALIDATION.md`]: SIGNED, [`${ARCHIVE}tasks.md`]: TASKS_DONE }),
    config,
  );
  assert.deepEqual(r.violations, []);
});

test("fails an archived change whose VALIDATION.md is not signed", () => {
  const r = evaluate(
    [{ status: "A", path: "backend/src/export.ts" }, { status: "A", path: `${ARCHIVE}VALIDATION.md` }],
    files({ [`${ARCHIVE}VALIDATION.md`]: UNSIGNED, [`${ARCHIVE}tasks.md`]: TASKS_DONE }),
    config,
  );
  assert.equal(r.violations.length, 3);
  assert.ok(r.violations.some((v) => /Firmado por/.test(v)));
  assert.ok(r.violations.some((v) => /Fecha/.test(v)));
  assert.ok(r.violations.some((v) => /confirmation box/.test(v)));
});

test("fails an archived change without VALIDATION.md", () => {
  const r = evaluate([{ status: "A", path: `${ARCHIVE}tasks.md` }], files({ [`${ARCHIVE}tasks.md`]: TASKS_DONE }), config);
  assert.match(r.violations[0], /missing VALIDATION.md/);
});

test("fails an archived change with unticked tasks", () => {
  const r = evaluate(
    [{ status: "A", path: `${ARCHIVE}tasks.md` }],
    files({ [`${ARCHIVE}VALIDATION.md`]: SIGNED, [`${ARCHIVE}tasks.md`]: TASKS_OPEN }),
    config,
  );
  assert.deepEqual(r.violations, [`${ARCHIVE}tasks.md: has unticked tasks.`]);
});

test("fails modifying an existing archived change", () => {
  const r = evaluate([{ status: "M", path: `${ARCHIVE}spec.md` }], files({}), config);
  assert.match(r.violations[0], /immutable/);
});

test("fails deleting or renaming an existing archived change", () => {
  assert.match(evaluate([{ status: "D", path: `${ARCHIVE}spec.md` }], files({}), config).violations[0], /immutable/);
  const moved = evaluate([{ status: "R", oldPath: `${ARCHIVE}spec.md`, path: "openspec/changes/x/spec.md" }], files({}), config);
  assert.match(moved.violations[0], /immutable/);
});

test("deleting production code also requires an archived change", () => {
  const r = evaluate([{ status: "D", path: "backend/src/old.ts" }], files({}), config);
  assert.match(r.violations[0], /without archiving an OpenSpec change/);
});

test("the real config treats the product packages under src/ as production code", async () => {
  const { readFileSync } = await import("node:fs");
  const real = JSON.parse(readFileSync(new URL("./sdd-gate.config.json", import.meta.url), "utf8"));
  for (const path of ["src/backend/main.ts", "src/frontend/app/App.tsx"]) {
    const { violations } = evaluate([{ status: "A", path }], () => "", real);
    assert.equal(violations.length, 1, `${path} must count as production code`);
  }
});
