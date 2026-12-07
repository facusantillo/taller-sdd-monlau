// Check: the skills for Claude Code (.claude/skills) and for Copilot and
// OpenCode (.agents/skills) are identical copies.
//
// The same skill lives in two folders because each tool reads its own. If one
// copy is edited and the other is not, two agents follow different
// instructions without anyone noticing. This check makes that fail.

import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const IGNORED = new Set([".openspec-target"]);

function listFiles(root) {
  if (!existsSync(root)) return [];
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (IGNORED.has(name)) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(relative(root, full).replaceAll("\\", "/"));
    }
  };
  walk(root);
  return out.sort();
}

const normalise = (text) => text.replaceAll("\r\n", "\n");

/** Returns a list of human-readable differences; empty means in sync. */
export function compare(rootA, rootB) {
  const a = new Set(listFiles(rootA));
  const b = new Set(listFiles(rootB));
  const problems = [];
  for (const file of a) {
    if (!b.has(file)) problems.push(`${file}: only in ${rootA}`);
    else if (normalise(readFileSync(join(rootA, file), "utf8")) !== normalise(readFileSync(join(rootB, file), "utf8"))) {
      problems.push(`${file}: differs between ${rootA} and ${rootB}`);
    }
  }
  for (const file of b) if (!a.has(file)) problems.push(`${file}: only in ${rootB}`);
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = compare(".agents/skills", ".claude/skills");
  if (problems.length) {
    console.error("Skills out of sync between .agents/skills and .claude/skills:");
    for (const p of problems) console.error(`  - ${p}`);
    console.error("Edit the skill in one folder and copy it to the other.");
    process.exit(1);
  }
  console.log("Skills in sync.");
}
