// SessionStart hook: give the agent the current state of the work.
//
// Instead of letting the agent explore the repository to find out what is in
// progress (and spend tokens doing it), print the active OpenSpec changes.
// What a SessionStart hook prints on stdout is added to the agent's context.
// Tolerant: if OpenSpec is not installed, it says so and lets the session go on.

import { spawnSync } from "node:child_process";

const result = spawnSync("openspec", ["list"], {
  encoding: "utf8",
  timeout: 10_000,
  shell: process.platform === "win32",
});

if (result.status === 0) {
  process.stdout.write(`Current OpenSpec changes (openspec list):\n${result.stdout.trim()}\n`);
} else {
  process.stdout.write("OpenSpec CLI not available: run `openspec list` once it is installed.\n");
}
process.exit(0);
