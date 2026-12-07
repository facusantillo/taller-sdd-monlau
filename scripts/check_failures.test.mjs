import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkFailure } from "./check_failures.mjs";

const doc = (prevention) => `# FAIL-0001: x\n\n## Causa raíz\n\nalgo\n\n## Prevención\n\n${prevention}\n`;

test("passes with a prevention", () => {
  assert.equal(checkFailure(doc("Test `src/domain/expense.test.ts` cubre el caso.")), null);
});

test("passes when Prevención is followed by another section", () => {
  assert.equal(checkFailure(doc("Regla en config.yaml.") + "\n## Notas\n\nnada\n"), null);
});

test("fails when the section is missing", () => {
  assert.match(checkFailure("# FAIL-0001: x\n\n## Causa raíz\n\nalgo\n"), /missing/);
});

test("fails when only the template comment is there", () => {
  assert.match(checkFailure(doc("<!-- Obligatoria -->")), /empty/);
});

test("fails when the next section starts right away", () => {
  assert.match(checkFailure("## Prevención\n\n## Notas\n\nalgo\n"), /empty/);
});

test("the template itself does not pass: it has to be filled in", () => {
  assert.match(checkFailure(readFileSync("docs/templates/FAILURE.md", "utf8")), /empty/);
});

test("handles Windows line endings", () => {
  assert.equal(checkFailure(doc("Hook nuevo.").replaceAll("\n", "\r\n")), null);
});
