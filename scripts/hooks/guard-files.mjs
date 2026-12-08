// PreToolUse hook: file guardrails.
//
// AGENTS.md *asks* the agent not to do these things; this hook makes sure it
// *cannot*. Instructions are probabilistic, hooks are deterministic.
//
// Blocks:
//   1. Any write under openspec/changes/archive/ (archived changes are immutable).
//   2. Reading or writing .env files (.env.example is allowed), also by
//      searching them with Grep (`path` or `glob`).
//   3. Filling in the signature of a VALIDATION.md (only a person signs).
//   4. Ticking the [MANUAL] validation task of a tasks.md.

import { pathToFileURL } from "node:url";
import { readEvent, toolName, toolInput, targetPaths, newText, deny, allow } from "./lib.mjs";

const WRITE_TOOL = /edit|write|create|replace|insert|notebook/i;

const SIGNED_BY = /Firmado por:[ \t]*[^\s<]/i;
const SIGNATURE_CHECKBOX = /-\s*\[x\]\s*Confirmo que he revisado/i;
const MANUAL_VALIDATION_TICKED = /-\s*\[x\]\s*\[MANUAL\]\s*Validaci/i;

function basename(path) {
  return path.split("/").pop() ?? "";
}

function isEnvFile(path) {
  const name = basename(path);
  if (name === ".env.example") return false;
  return name === ".env" || name.startsWith(".env.");
}

/** A search glob (Grep's `glob`) that can match a .env file other than .env.example. */
function globReachesEnv(glob) {
  return typeof glob === "string" && glob.replaceAll(".env.example", "").includes(".env");
}

/** Returns the reason to block, or null to allow. Pure: easy to test. */
export function evaluate(tool, input) {
  const paths = targetPaths(input);
  const writing = WRITE_TOOL.test(tool);
  const text = newText(input);

  if (globReachesEnv(input.glob)) {
    return `the pattern ${input.glob} reaches .env files, which may contain secrets. Agents never read them; ask the person.`;
  }

  for (const path of paths) {
    if (isEnvFile(path)) {
      return `${path} may contain secrets. Agents never read or write .env files; ask the person to do it.`;
    }
    if (!writing) continue;
    if (path.includes("openspec/changes/archive/")) {
      return "archived changes are immutable. A correction is a new OpenSpec change.";
    }
    if (basename(path) === "VALIDATION.md" && (SIGNED_BY.test(text) || SIGNATURE_CHECKBOX.test(text))) {
      return "the signature of VALIDATION.md belongs to a person. Draft the evidence, leave the 'Firma' section empty.";
    }
    if (basename(path) === "tasks.md" && MANUAL_VALIDATION_TICKED.test(text)) {
      return "the [MANUAL] validation task is ticked by the person who signs VALIDATION.md, never by the agent.";
    }
  }
  return null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const event = readEvent();
  const reason = evaluate(toolName(event), toolInput(event));
  if (reason) deny(reason);
  allow();
}
