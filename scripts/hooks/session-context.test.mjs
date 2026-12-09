import { test } from "node:test";
import assert from "node:assert/strict";
import { globalOpenspecNotice, parseVersion } from "./session-context.mjs";

test("parseVersion finds the version in the CLI output", () => {
  assert.equal(parseVersion("2.3.0\n"), "2.3.0");
  assert.equal(parseVersion("openspec 1.4.1"), "1.4.1");
  assert.equal(parseVersion("3.0.0-rc.1\n"), "3.0.0-rc.1");
});

test("parseVersion returns null without a version", () => {
  assert.equal(parseVersion(""), null);
  assert.equal(parseVersion(undefined), null);
  assert.equal(parseVersion("command not found"), null);
});

test("a global openspec of another version gets a notice with the npx command", () => {
  const notice = globalOpenspecNotice("2.3.0", "1.4.1");
  assert.match(notice, /global openspec 1\.4\.1/);
  assert.match(notice, /pins 2\.3\.0/);
  assert.match(notice, /npx --no-install openspec/);
});

test("no notice when the global matches or there is no global", () => {
  assert.equal(globalOpenspecNotice("2.3.0", "2.3.0"), null);
  assert.equal(globalOpenspecNotice("2.3.0", null), null);
  assert.equal(globalOpenspecNotice(null, "1.4.1"), null);
});
