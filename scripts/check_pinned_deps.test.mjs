import { test } from "node:test";
import assert from "node:assert/strict";
import { checkManifest, checkLockfile, checkWorkspaces } from "./check_pinned_deps.mjs";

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

// Workspaces: every package declared in the root package.json is checked too.
// readManifest(dir) returns the parsed package.json of that folder, or null.

test("workspaces: accepts packages with exact versions", () => {
  const manifests = {
    "src/backend": { dependencies: { express: "5.3.0" } },
    "src/frontend": { devDependencies: { vite: "8.4.2" } },
  };
  const problems = checkWorkspaces({ workspaces: ["src/backend", "src/frontend"] }, (dir) => manifests[dir] ?? null);
  assert.deepEqual(problems, []);
});

test("workspaces: rejects a range in any package, naming the package", () => {
  const manifests = {
    "src/backend": { dependencies: { express: "^5.3.0" } },
    "src/frontend": { devDependencies: { vite: "~8.4.2" } },
  };
  const problems = checkWorkspaces({ workspaces: ["src/backend", "src/frontend"] }, (dir) => manifests[dir] ?? null);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /src\/backend\/package\.json/);
  assert.match(problems[1], /src\/frontend\/package\.json/);
});

test("workspaces: reports a declared package without package.json", () => {
  const problems = checkWorkspaces({ workspaces: ["src/backend", "src/missing"] }, (dir) =>
    dir === "src/backend" ? { dependencies: {} } : null,
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /src\/missing/);
});

test("workspaces: no workspaces means nothing to check", () => {
  assert.deepEqual(checkWorkspaces({}, () => null), []);
});

test("lockfile: workspace package entries are local, not downloaded", () => {
  const lock = {
    packages: {
      "": { name: "app", workspaces: ["src/backend"] },
      "src/backend": { name: "@app/backend", version: "0.0.0" },
      "node_modules/@app/backend": { resolved: "src/backend", link: true },
      "src/backend/node_modules/a": { resolved: "https://registry.npmjs.org/a/-/a-1.0.0.tgz", integrity: "sha512-x" },
    },
  };
  assert.deepEqual(checkLockfile(lock), []);
});

test("lockfile: a package nested in a workspace still needs its hash", () => {
  const lock = {
    packages: {
      "src/backend/node_modules/a": { resolved: "https://registry.npmjs.org/a/-/a-1.0.0.tgz" },
    },
  };
  assert.equal(checkLockfile(lock).length, 1);
});
