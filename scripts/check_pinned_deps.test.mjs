import { test } from "node:test";
import assert from "node:assert/strict";
import { checkManifest, checkLockfile } from "./check_pinned_deps.mjs";

test("accepts exact versions, prereleases included", () => {
  assert.deepEqual(checkManifest({ devDependencies: { a: "1.2.3", b: "2.0.0-beta.1" } }), []);
});

test("rejects caret, tilde, ranges, wildcards and tags", () => {
  const problems = checkManifest({
    dependencies: { a: "^1.2.3", b: "~1.2.3", c: ">=1.0.0", d: "*", e: "latest", f: "1.x" },
  });
  assert.equal(problems.length, 6);
});

test("rejects git, url and file sources", () => {
  const problems = checkManifest({
    dependencies: { a: "github:user/repo", b: "https://example.com/a.tgz", c: "file:../c" },
  });
  assert.equal(problems.length, 3);
});

test("checks overrides, nested ones too", () => {
  assert.deepEqual(checkManifest({ overrides: { tar: "8.1.4", x: { ".": "1.0.0", y: "2.0.0" } } }), []);
  assert.equal(checkManifest({ overrides: { tar: "^8.1.4", x: { y: "~2.0.0" } } }).length, 2);
});

test("lockfile: accepts registry packages with integrity", () => {
  const lock = {
    packages: {
      "": { name: "app" },
      "node_modules/a": { resolved: "https://registry.npmjs.org/a/-/a-1.0.0.tgz", integrity: "sha512-x" },
      "node_modules/b": { link: true },
    },
  };
  assert.deepEqual(checkLockfile(lock), []);
});

test("lockfile: rejects a missing hash and a foreign source", () => {
  const lock = {
    packages: {
      "node_modules/a": { resolved: "https://registry.npmjs.org/a/-/a-1.0.0.tgz" },
      "node_modules/b": { resolved: "https://evil.example/b.tgz", integrity: "sha512-x" },
    },
  };
  assert.equal(checkLockfile(lock).length, 2);
});
