// PreToolUse hook: shell guardrails.
//
// Blocks commands that are destructive, that skip the repository's own
// checks, or that touch secrets. The person can still run them by hand.

import { pathToFileURL } from "node:url";
import { readEvent, toolInput, command, deny, allow } from "./lib.mjs";

const RULES = [
  {
    pattern: /\bgit\s+push\b/,
    reason: "agents never push. The person reviews the commits and pushes.",
  },
  {
    pattern: /\bgit\s+(commit|push|merge)\b[^|;&]*--no-verify\b/,
    reason: "--no-verify skips the repository checks. Fix what the check reports instead.",
  },
  {
    pattern: /\bgit\s+reset\s+[^|;&]*--hard\b/,
    reason: "git reset --hard discards work. Ask the person.",
  },
  {
    pattern: /\bgit\s+clean\s+-[a-zA-Z]*f/,
    reason: "git clean -f deletes untracked files. Ask the person.",
  },
  {
    pattern: /\brm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)\b/,
    reason: "rm -rf is destructive. Delete specific files, or ask the person.",
  },
  {
    pattern: /(^|[\s"'=/\\])\.env(\.(?!example\b)[\w-]+)?(?=$|[\s"';|&)])/,
    reason: ".env files may contain secrets. Agents never read or write them; ask the person.",
  },
];

/** Returns the reason to block, or null to allow. */
export function evaluate(cmd) {
  for (const rule of RULES) {
    if (rule.pattern.test(cmd)) return rule.reason;
  }
  return null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const reason = evaluate(command(toolInput(readEvent())));
  if (reason) deny(reason);
  allow();
}
