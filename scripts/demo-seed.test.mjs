// The demo dataset must respect the product rules before it reaches a
// database: nobody decides their own expense, every rejection has a reason,
// only managers decide. `--dry-run` runs those checks and prints the data
// without connecting to anything. It runs with plain Node (type stripping):
// the CI harness job installs without the optional esbuild binaries tsx needs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

function dryRun() {
  return spawnSync(process.execPath, ["scripts/demo-seed.mts", "--dry-run"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: "" },
  });
}

test("the demo dataset passes its own checks and lists 6 accounts and 16 expenses", () => {
  const r = dryRun();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Gastos: 16/);
  assert.equal((r.stdout.match(/@equipo\.test/g) ?? []).length, 6);
});

test("each manager sees 5 pending expenses of other people", () => {
  assert.match(dryRun().stdout, /Contador de Pendientes: Ana 5, Luis 5/);
});
