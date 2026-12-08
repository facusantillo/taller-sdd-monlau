// Check: every dependency is pinned to an exact version, and every package in
// the lockfile is verified by hash and comes from the public npm registry.
//
// Why: a range such as "^2.3.1" accepts any later 2.x publication. If a package
// is withdrawn and someone republishes the name with a higher version, or an
// account is compromised, the next `npm install` takes the new code without a
// person deciding it. An exact version plus the lockfile's integrity hash means
// a dependency only changes through a reviewed commit.
//
// .npmrc sets save-exact=true so that `npm install <pkg>` already writes exact
// versions; this check catches anything written by hand.

import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

const EXACT = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const SECTIONS = ["dependencies", "devDependencies", "optionalDependencies", "overrides"];
const REGISTRY = "https://registry.npmjs.org/";

/** Returns problems in package.json; empty means every version is exact. */
export function checkManifest(pkg) {
  const problems = [];
  const visit = (section, path, value) => {
    if (typeof value === "object" && value !== null) {
      // Nested overrides: { "pkg": { ".": "1.0.0", "child": "2.0.0" } }
      for (const [k, v] of Object.entries(value)) visit(section, [...path, k], v);
    } else if (!EXACT.test(String(value))) {
      problems.push(`${section}: ${path.join(" > ")} is "${value}"; use an exact version such as "1.2.3".`);
    }
  };
  for (const section of SECTIONS) {
    for (const [name, value] of Object.entries(pkg[section] ?? {})) visit(section, [name], value);
  }
  return problems;
}

/**
 * Returns problems in the package.json of every workspace declared in the root
 * package.json. readManifest(dir) returns that folder's parsed package.json, or
 * null when it does not exist. Problems name the file they come from.
 */
export function checkWorkspaces(rootPkg, readManifest) {
  const problems = [];
  for (const dir of rootPkg.workspaces ?? []) {
    const manifest = readManifest(dir);
    if (!manifest) {
      problems.push(`${dir}: declared in workspaces but has no package.json.`);
      continue;
    }
    for (const p of checkManifest(manifest)) problems.push(`${dir}/package.json: ${p}`);
  }
  return problems;
}

/** Returns problems in package-lock.json; empty means every package is verified. */
export function checkLockfile(lock) {
  const problems = [];
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    // The root and the workspace folders (e.g. "src/backend") are local code,
    // not downloads: only paths under a node_modules/ come from a registry.
    if (path === "" || entry.link || !path.includes("node_modules/")) continue;
    if (!entry.integrity) problems.push(`${path}: no integrity hash in package-lock.json.`);
    if (entry.resolved && !entry.resolved.startsWith(REGISTRY)) {
      problems.push(`${path}: resolved from ${entry.resolved}, not from ${REGISTRY}.`);
    }
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rootPkg = JSON.parse(readFileSync("package.json", "utf8"));
  const problems = checkManifest(rootPkg);
  problems.push(
    ...checkWorkspaces(rootPkg, (dir) => {
      const file = `${dir}/package.json`;
      return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
    }),
  );
  if (!existsSync("package-lock.json")) problems.push("package-lock.json is missing; commit it.");
  else problems.push(...checkLockfile(JSON.parse(readFileSync("package-lock.json", "utf8"))));

  if (problems.length) {
    console.error("Dependencies not pinned:");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log("Dependencies pinned.");
}
