// SessionStart hook: give the agent the current state of the work.
//
// Instead of letting the agent explore the repository to find out what is in
// progress (and spend tokens doing it), print the active OpenSpec changes.
// What a SessionStart hook prints on stdout is added to the agent's context.
//
// OpenSpec runs through the project (`npx --no-install`), never from the
// PATH: a global install may be another version (FAIL-0001). If one is on the
// PATH with a different version, the agent is told at the start.
// Tolerant: if OpenSpec is not installed, it says so and lets the session go on.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** The first x.y.z version in a command's output, or null. */
export function parseVersion(output) {
  return /\d+\.\d+\.\d+[\w.-]*/.exec(output ?? "")?.[0] ?? null;
}

/** A notice when a global openspec differs from the pinned one, or null. */
export function globalOpenspecNotice(pinned, globalVersion) {
  if (!pinned || !globalVersion || pinned === globalVersion) return null;
  return (
    `Warning: a global openspec ${globalVersion} is on the PATH, but this repository pins ${pinned}. ` +
    "Run OpenSpec as `npx --no-install openspec …`, also when a skill writes `openspec …`."
  );
}

function run(command, args) {
  return spawnSync(command, args, {
    encoding: "utf8",
    timeout: 10_000,
    shell: process.platform === "win32",
  });
}

function pinnedVersion() {
  try {
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    return pkg.devDependencies?.["@fission-ai/openspec"] ?? null;
  } catch {
    return null;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const list = run("npx", ["--no-install", "openspec", "list"]);
  if (list.status === 0) {
    process.stdout.write(`Current OpenSpec changes (npx --no-install openspec list):\n${list.stdout.trim()}\n`);
  } else {
    process.stdout.write("OpenSpec CLI not available: run `npm ci`, then `npx --no-install openspec list`.\n");
  }

  const global = run("openspec", ["--version"]);
  const notice = globalOpenspecNotice(pinnedVersion(), global.status === 0 ? parseVersion(global.stdout) : null);
  if (notice) process.stdout.write(`${notice}\n`);
  process.exit(0);
}
