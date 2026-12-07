// Runs the codegraph pinned in package.json, with every outbound connection
// that is not needed turned off. Every entry point (npm scripts, the MCP
// configs of each agent) goes through here, so the opt-outs live in one place.
//
//   CODEGRAPH_TELEMETRY=0, DO_NOT_TRACK=1  no usage statistics
//   CODEGRAPH_NO_UPDATE_CHECK=1            no check for new releases; versions
//                                          change through package.json
//   CODEGRAPH_NO_DOWNLOAD=1                if the platform bundle is missing,
//                                          fail instead of downloading one from
//                                          GitHub outside the lockfile
//
// It never uses npx or a global install: only the copy verified by hash in
// package-lock.json runs.
//
// Usage: node scripts/codegraph.mjs <codegraph arguments>

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const shim = fileURLToPath(new URL("../node_modules/@colbymchenry/codegraph/npm-shim.js", import.meta.url));

if (!existsSync(shim)) {
  console.error("codegraph is not installed. Run `npm ci` in the repository root.");
  process.exit(1);
}

const env = {
  ...process.env,
  CODEGRAPH_TELEMETRY: "0",
  DO_NOT_TRACK: "1",
  CODEGRAPH_NO_UPDATE_CHECK: "1",
  CODEGRAPH_NO_DOWNLOAD: "1",
};

const child = spawn(process.execPath, [shim, ...process.argv.slice(2)], { stdio: "inherit", env });
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
