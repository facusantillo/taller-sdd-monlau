// Check: the backend layer rules of openspec/config.yaml hold in the code.
//
// Why: "domain imports nothing from the other layers, nor from Express or
// Prisma" is easy to break by accident and easy to miss in a review. This
// turns the rule (gate G-03 of 02-solution.md) into a check that runs in the
// pre-commit and in CI.
//
// Layers live directly under src/backend/: domain, application,
// infrastructure, api. Files outside them (main.ts, test/, prisma.config.ts)
// wire or test the pieces and have no rules. Generated code is skipped.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { posix } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = "src/backend";
const LAYERS = ["domain", "application", "infrastructure", "api"];
const SKIP_DIRS = new Set(["node_modules", "generated", "dist"]);

/** What each layer must not import: other layers and npm packages. */
const FORBIDDEN = {
  domain: { layers: ["application", "infrastructure", "api"], packages: ["express", "@prisma/"] },
  application: { layers: ["infrastructure", "api"], packages: ["express", "@prisma/"] },
  api: { layers: ["infrastructure"], packages: ["@prisma/"] },
  infrastructure: { layers: ["api"], packages: [] },
};

/** Removes comments, keeping strings intact (a URL inside a string is not a comment). */
function stripComments(source) {
  let out = "";
  let quote = null;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    if (quote) {
      out += ch;
      if (ch === "\\") out += source[++i] ?? "";
      else if (ch === quote) quote = null;
    } else if (ch === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i++;
      out += "\n";
    } else if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i++;
      i++;
    } else {
      if (ch === '"' || ch === "'" || ch === "`") quote = ch;
      out += ch;
    }
  }
  return out;
}

const IMPORT_PATTERNS = [
  /\bimport\s+(?:type\s+)?[^'"`;]*?\bfrom\s*(['"])([^'"]+)\1/g, // import x from "…", import type
  /\bexport\s+(?:type\s+)?[^'"`;]*?\bfrom\s*(['"])([^'"]+)\1/g, // export … from "…"
  /\bimport\s*(['"])([^'"]+)\1/g, // import "…"
  /\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g, // import("…")
];

/** Returns the module specifiers a source file imports, in order of appearance. */
export function findImports(source) {
  const code = stripComments(source);
  const found = [];
  for (const pattern of IMPORT_PATTERNS) {
    for (const m of code.matchAll(pattern)) found.push({ at: m.index, spec: m[2] });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.spec);
}

/** Layer of a path relative to src/backend/, or null when it is outside the layers. */
function layerOf(path) {
  const first = path.split("/")[0];
  return LAYERS.includes(first) ? first : null;
}

/** Returns problems for one file. `file` is relative to src/backend/, with forward slashes. */
export function checkFile(file, source) {
  const layer = layerOf(file);
  if (!layer) return [];
  const rules = FORBIDDEN[layer];
  const problems = [];
  for (const spec of findImports(source)) {
    if (spec.startsWith(".")) {
      const target = posix.normalize(posix.join(posix.dirname(file), spec));
      const targetLayer = layerOf(target);
      if (targetLayer && rules.layers.includes(targetLayer)) {
        problems.push(`${ROOT}/${file}: ${layer} must not import from ${targetLayer} ("${spec}").`);
      }
    } else if (rules.packages.some((p) => (p.endsWith("/") ? spec.startsWith(p) : spec === p || spec.startsWith(`${p}/`)))) {
      problems.push(`${ROOT}/${file}: ${layer} must not import "${spec}".`);
    }
  }
  return problems;
}

/** Returns problems for a list of { path, source }, skipping generated code and node_modules. */
export function checkLayers(files) {
  return files
    .filter((f) => !f.path.split("/").some((part) => SKIP_DIRS.has(part)))
    .flatMap((f) => checkFile(f.path, f.source));
}

function listSources(dir, prefix = "") {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) files.push(...listSources(`${dir}/${entry.name}`, rel));
    } else if (/\.(ts|tsx|mts)$/.test(entry.name)) {
      files.push({ path: rel, source: readFileSync(`${dir}/${entry.name}`, "utf8") });
    }
  }
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!existsSync(ROOT)) {
    console.log(`No ${ROOT} yet: nothing to check.`);
    process.exit(0);
  }
  const problems = checkLayers(listSources(ROOT));
  if (problems.length) {
    console.error("Layer rules broken (openspec/config.yaml, ARCHITECTURE RULES):");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log("Layer rules respected.");
}
