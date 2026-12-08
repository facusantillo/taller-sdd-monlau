// Tests for the layer rules check. Run with: npm run test:harness

import { test } from "node:test";
import assert from "node:assert/strict";
import { findImports, checkFile, checkLayers } from "./check_layers.mjs";

test("finds the four import forms, type-only imports included", () => {
  const source = [
    'import { a } from "./a.js";',
    'import type { B } from "../b.js";',
    'export { c } from "./c.js";',
    'export * from "./d.js";',
    'import "./side-effect.js";',
    'const e = await import("./e.js");',
    "import {",
    "  f,",
    '} from "./f.js";',
  ].join("\n");
  assert.deepEqual(findImports(source), [
    "./a.js",
    "../b.js",
    "./c.js",
    "./d.js",
    "./side-effect.js",
    "./e.js",
    "./f.js",
  ]);
});

test("ignores imports inside comments and plain strings", () => {
  const source = ['// import x from "../api/app.js";', 'const s = "from ../api";'].join("\n");
  assert.deepEqual(findImports(source), []);
});

// Paths are relative to src/backend/.
const forbidden = [
  ["domain/health.ts", "../application/check-health.js"],
  ["domain/health.ts", "../infrastructure/prisma/client.js"],
  ["domain/health.ts", "../api/app.js"],
  ["domain/health.ts", "express"],
  ["domain/health.ts", "@prisma/client"],
  ["application/check-health.ts", "../infrastructure/prisma/client.js"],
  ["application/check-health.ts", "../api/app.js"],
  ["application/check-health.ts", "express"],
  ["application/check-health.ts", "@prisma/adapter-pg"],
  ["api/app.ts", "../infrastructure/config/load-config.js"],
  ["api/app.ts", "@prisma/client"],
  ["infrastructure/prisma/probe.ts", "../../api/app.js"],
];

for (const [file, spec] of forbidden) {
  test(`rejects ${file} importing ${spec}`, () => {
    const problems = checkFile(file, `import x from "${spec}";`);
    assert.equal(problems.length, 1);
    assert.match(problems[0], new RegExp(file.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")));
  });
}

test("rejects a type-only import across layers too", () => {
  assert.equal(checkFile("domain/health.ts", 'import type { Request } from "express";').length, 1);
});

const allowed = [
  ["infrastructure/prisma/probe.ts", "../../domain/health.js"],
  ["infrastructure/config/load-config.ts", "zod"],
  ["application/check-health.ts", "../domain/health.js"],
  ["api/app.ts", "../application/check-health.js"],
  ["api/app.ts", "../domain/health.js"],
  ["api/app.ts", "express"],
  ["api/app.ts", "./errors.js"],
  ["domain/health.ts", "./other.js"],
  ["main.ts", "./infrastructure/prisma/client.js"],
  ["main.ts", "./api/app.js"],
  ["test/api/health.test.ts", "../../infrastructure/prisma/probe.js"],
  ["test/api/health.test.ts", "@prisma/client"],
];

for (const [file, spec] of allowed) {
  test(`allows ${file} importing ${spec}`, () => {
    assert.deepEqual(checkFile(file, `import x from "${spec}";`), []);
  });
}

test("skips generated code and node_modules", () => {
  const files = [
    { path: "infrastructure/prisma/generated/client.ts", source: 'import x from "../../../api/app.js";' },
    { path: "node_modules/pkg/index.ts", source: 'import x from "express";' },
    { path: "domain/health.ts", source: 'import x from "express";' },
  ];
  const problems = checkLayers(files);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /domain\/health\.ts/);
});
