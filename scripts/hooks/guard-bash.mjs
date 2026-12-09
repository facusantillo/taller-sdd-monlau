// PreToolUse hook: shell guardrails.
//
// Blocks commands that are destructive, that skip the repository's own
// checks, or that touch secrets. The person can still run them by hand.
//
// The same rules hold in Bash, PowerShell and cmd syntax, because on Windows
// Claude Code runs commands through PowerShell and a command can be wrapped in
// cmd /c. Rules read the command text: they stop an agent's honest mistakes,
// not someone set on getting around them.

import { pathToFileURL } from "node:url";
import { readEvent, toolInput, command, deny, allow } from "./lib.mjs";

// git, git.exe or a quoted path to it, plus global options before the
// subcommand: git -C <dir> push, git --no-pager push, git -c k=v commit.
const GIT = String.raw`\bgit(?:\.exe)?["']?(?:\s+-[Cc]\s+\S+|\s+--?[\w-]+(?:=\S+)?)*\s+`;
const git = (rest) => new RegExp(GIT + rest);

// Inside one command of a chain (stops at |, ;, & and new lines).
const SAME = String.raw`[^|;&\n]*`;

const RULES = [
  {
    pattern: git(String.raw`push\b`),
    reason: "agents never push. The person reviews the commits and pushes.",
  },
  {
    pattern: new RegExp(String.raw`\b(?:Start-Process|saps|start)\b` + SAME + String.raw`\bgit(?:\.exe)?\b` + SAME + String.raw`\bpush\b`, "i"),
    reason: "agents never push. The person reviews the commits and pushes.",
  },
  {
    pattern: git(String.raw`(?:commit|push|merge)\b` + SAME + String.raw`--no-verify\b`),
    reason: "--no-verify skips the repository checks. Fix what the check reports instead.",
  },
  {
    pattern: git(String.raw`reset\s` + SAME + String.raw`--hard\b`),
    reason: "git reset --hard discards work. Ask the person.",
  },
  {
    pattern: git(String.raw`clean\s+-[a-zA-Z]*f`),
    reason: "git clean -f deletes untracked files. Ask the person.",
  },
  {
    // rm -rf, rm -fr, rm -r -f, rm --recursive --force.
    pattern: new RegExp(
      String.raw`\brm\b(?=` + SAME + String.raw`\s(?:-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)\b)` +
      String.raw`(?=` + SAME + String.raw`\s(?:-[a-zA-Z]*f[a-zA-Z]*|--force)\b)`,
    ),
    reason: "rm -rf is destructive. Delete specific files, or ask the person.",
  },
  {
    // PowerShell: Remove-Item and its aliases with -Recurse and -Force
    // (any abbreviation: -r, -fo).
    pattern: new RegExp(
      String.raw`\b(?:Remove-Item|ri|rm|rmdir|rd|del|erase)\b` +
      String.raw`(?=` + SAME + String.raw`\s-r[a-z]*\b)(?=` + SAME + String.raw`\s-fo[a-z]*\b)`,
      "i",
    ),
    reason: "Remove-Item -Recurse -Force is destructive. Delete specific files, or ask the person.",
  },
  {
    // cmd: rmdir /s, rd /s, del /s, erase /s.
    pattern: new RegExp(String.raw`\b(?:rmdir|rd|del|erase)\b` + SAME + String.raw`\s\/s\b`, "i"),
    reason: "a recursive delete (/s) is destructive. Delete specific files, or ask the person.",
  },
  {
    pattern: /(^|[\s"'=/\\])\.env(\.(?!example\b)[\w-]+)?(?=$|[\s"';|&)])/,
    reason: ".env files may contain secrets. Agents never read or write them; ask the person.",
  },
  {
    // npx, npx.cmd, npm exec and npm x download a package that is not
    // installed. Only --no-install (or --no) keeps them to the repository's
    // pinned copies (FAIL-0001, FAIL-0017).
    pattern: new RegExp(
      String.raw`(?:^|[|;&\n(]|["']|\/c)\s*(?:npx(?:\.cmd)?|npm(?:\.cmd)?\s+(?:exec|x))\s` +
        String.raw`(?!(?:` + SAME + String.raw`\s)?--no(?:-install)?(?=[\s"']|$))`,
      "i",
    ),
    reason:
      "npx without --no-install can download a tool the repository does not have. Use the npm scripts in AGENTS.md, " +
      "or npx --no-install for a pinned dependency; if a tool is missing, ask the person.",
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
