// SDD gate: runs on every pull request, over the diff against the base branch.
//
// It enforces, mechanically, what the methodology says:
//   1. Archived changes are immutable: a PR may add archived changes, never
//      modify, rename or delete existing ones.
//   2. No production code without an OpenSpec change: if the PR touches
//      production code, it must archive at least one change.
//   3. Archived means validated: every change archived in the PR has a
//      VALIDATION.md signed by a person and a tasks.md with every task ticked.
//
// The gate checks that the signature exists and has the right shape, not the
// quality of the evidence: that is the person's responsibility.
//
// Usage: node scripts/sdd_gate.mjs [base-ref]   (default: origin/main)

import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SIGNED_BY = /^\s*-\s*Firmado por:[ \t]*(?!<!--)(\S.*)$/m;
const SIGNED_ON = /^\s*-\s*Fecha:[ \t]*\d{4}-\d{2}-\d{2}/m;
const CONFIRMED = /^\s*-\s*\[x\]\s*Confirmo que he revisado/im;
const OPEN_TASK = /^\s*-\s*\[ \]/m;

/** Parses `git diff --name-status -M` output. */
export function parseNameStatus(text) {
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [status, a, b] = line.split("\t");
      const s = status[0];
      return s === "R" || s === "C" ? { status: s, oldPath: a, path: b } : { status: s, path: a };
    });
}

/** Folder of an archived change, e.g. openspec/changes/archive/2026-12-08-export-csv/ */
function archivedChangeDir(path, archiveDir) {
  if (!path.startsWith(archiveDir)) return null;
  const name = path.slice(archiveDir.length).split("/")[0];
  return name && name !== ".gitkeep" ? `${archiveDir}${name}/` : null;
}

/**
 * Returns { violations, notes }. Pure: the diff and a file reader come in,
 * so the rules can be tested without a git repository.
 */
export function evaluate(changes, readFile, config) {
  const { productionPaths, archiveDir } = config;
  const violations = [];
  const notes = [];

  // 1. Archived changes are immutable.
  for (const c of changes) {
    const touchedOld = c.oldPath && archivedChangeDir(c.oldPath, archiveDir);
    const touched = c.status !== "A" && c.status !== "R" && c.status !== "C" && archivedChangeDir(c.path, archiveDir);
    if (touchedOld || touched) {
      violations.push(`Modifies an archived change (${c.oldPath ?? c.path}). Archived changes are immutable: open a new change.`);
    }
  }

  // Changes archived by this PR: files added (or moved) into the archive.
  const archived = new Set();
  for (const c of changes) {
    if (c.status === "A" || c.status === "R" || c.status === "C") {
      const dir = archivedChangeDir(c.path, archiveDir);
      if (dir) archived.add(dir);
    }
  }

  // 2. Production code needs an archived change.
  // Deleting production code changes behaviour too, so deletions count.
  const production = changes.filter((c) => productionPaths.some((p) => c.path.startsWith(p)));
  if (production.length && archived.size === 0) {
    violations.push(
      `Changes production code (${production[0].path}${production.length > 1 ? ` and ${production.length - 1} more` : ""}) ` +
        "without archiving an OpenSpec change. Production code enters together with its validated, archived change.",
    );
  }
  if (!production.length) notes.push("No production code in this PR.");

  // 3. Every change archived here is validated.
  for (const dir of archived) {
    const validation = readFile(`${dir}VALIDATION.md`);
    if (validation === null) {
      violations.push(`${dir}: missing VALIDATION.md. Archiving requires a validation signed by a person.`);
    } else {
      if (!SIGNED_BY.test(validation)) violations.push(`${dir}VALIDATION.md: "Firmado por" is empty.`);
      if (!SIGNED_ON.test(validation)) violations.push(`${dir}VALIDATION.md: "Fecha" is missing or not AAAA-MM-DD.`);
      if (!CONFIRMED.test(validation)) violations.push(`${dir}VALIDATION.md: the confirmation box is not ticked.`);
    }
    const tasks = readFile(`${dir}tasks.md`);
    if (tasks === null) violations.push(`${dir}: missing tasks.md.`);
    else if (OPEN_TASK.test(tasks)) violations.push(`${dir}tasks.md: has unticked tasks.`);
    notes.push(`Archived in this PR: ${dir}`);
  }

  return { violations, notes };
}

function readFromWorkingTree(path) {
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2] ?? "origin/main";
  const config = JSON.parse(readFileSync("scripts/sdd-gate.config.json", "utf8"));
  const diff = execFileSync("git", ["diff", "--name-status", "-M", `${base}...HEAD`], { encoding: "utf8" });
  const { violations, notes } = evaluate(parseNameStatus(diff), readFromWorkingTree, config);

  for (const n of notes) console.log(`· ${n}`);
  if (violations.length) {
    console.error("\nSDD gate FAILED:");
    for (const v of violations) console.error(`  ✗ ${v}`);
    process.exit(1);
  }
  console.log("\nSDD gate passed.");
}
