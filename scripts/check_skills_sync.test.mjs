// Tests for check_skills_sync. Run with: npm run test:harness

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { compare } from "./check_skills_sync.mjs";

function skills(files) {
  const root = mkdtempSync(join(tmpdir(), "skills-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

test("passes when both copies are identical", () => {
  const files = { "create-prd/SKILL.md": "# PRD\n" };
  assert.deepEqual(compare(skills(files), skills(files)), []);
});

test("ignores line-ending differences", () => {
  assert.deepEqual(compare(skills({ "a/SKILL.md": "x\ny\n" }), skills({ "a/SKILL.md": "x\r\ny\r\n" })), []);
});

test("fails when one copy was edited", () => {
  const problems = compare(skills({ "a/SKILL.md": "v1" }), skills({ "a/SKILL.md": "v2" }));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /differs/);
});

test("fails when a skill exists in only one folder", () => {
  const problems = compare(skills({ "a/SKILL.md": "x", "b/SKILL.md": "y" }), skills({ "a/SKILL.md": "x" }));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /b\/SKILL\.md: only in/);
});

test("ignores the OpenSpec marker file", () => {
  assert.deepEqual(compare(skills({ "a/SKILL.md": "x", ".openspec-target": "claude" }), skills({ "a/SKILL.md": "x" })), []);
});
