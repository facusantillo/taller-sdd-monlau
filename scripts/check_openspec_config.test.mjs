import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { configWarnings, sectionKeys } from "./check_openspec_config.mjs";

const SAMPLE = `schema: spec-driven

rules:
  proposal:
    - One rule.
  tasks:
    - Another rule.

operations:
  apply:
    guidance:
      - Tick each box.
  archive:
    guidance:
      - Do not archive unsigned.
`;

test("sectionKeys lists the artifacts under rules and the operations", () => {
  assert.deepEqual(sectionKeys(SAMPLE, "rules"), ["proposal", "tasks"]);
  assert.deepEqual(sectionKeys(SAMPLE, "operations"), ["apply", "archive"]);
  assert.deepEqual(sectionKeys(SAMPLE, "missing"), []);
});

test("sectionKeys reads the real config: every artifact and both operations", () => {
  const real = readFileSync("openspec/config.yaml", "utf8");
  assert.deepEqual(sectionKeys(real, "rules"), ["proposal", "design", "specs", "tasks"]);
  assert.deepEqual(sectionKeys(real, "operations"), ["apply", "archive"]);
});

test("configWarnings catches the CLI warnings for ignored guidance and rules", () => {
  const stderr = [
    "Guidance for operation 'apply' must be an array of strings, ignoring this operation's guidance",
    "Rules for 'specs' must be an array of strings, ignoring this artifact's rules.",
    "",
  ].join("\n");
  assert.equal(configWarnings(stderr).length, 2);
});

test("configWarnings ignores clean output", () => {
  assert.deepEqual(configWarnings(""), []);
  assert.deepEqual(configWarnings("Schema: spec-driven\nNext: openspec status"), []);
});
