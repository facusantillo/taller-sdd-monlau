// Check: every failure recorded in docs/failures/ has a non-empty
// "## Prevención" section.
//
// A failure without prevention is an anecdote: the point of recording it is
// that something durable (a test, a check, a hook, a rule) stops it from
// happening again. Template comments do not count as content.
//
// Tolerant: with no failures recorded yet it passes with a note.

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const DIR = "docs/failures";
const FAILURE_FILE = /^FAIL-\d{4}-.+\.md$/;

/** Returns the reason the document fails, or null if it has a prevention. */
export function checkFailure(text) {
  const normalised = text.replaceAll("\r\n", "\n");
  const match = /^##\s+Prevención\s*$/m.exec(normalised);
  if (!match) return 'missing the "## Prevención" section.';
  const rest = normalised.slice(match.index + match[0].length);
  const section = rest.split(/^##\s/m)[0];
  const content = section.replace(/<!--[\s\S]*?-->/g, "").trim();
  if (!content) return 'the "## Prevención" section is empty.';
  return null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => FAILURE_FILE.test(f)) : [];
  if (!files.length) {
    console.log("No failures recorded yet.");
    process.exit(0);
  }
  const problems = [];
  for (const f of files) {
    const reason = checkFailure(readFileSync(join(DIR, f), "utf8"));
    if (reason) problems.push(`${DIR}/${f}: ${reason}`);
  }
  if (problems.length) {
    console.error("Failures without prevention:");
    for (const p of problems) console.error(`  - ${p}`);
    console.error("Say what durable test, check, hook or rule stops it from happening again.");
    process.exit(1);
  }
  console.log(`Failures with prevention: ${files.length}.`);
}
