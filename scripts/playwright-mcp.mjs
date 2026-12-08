// Runs the Playwright MCP server pinned in package.json (D-53), so the agent
// can check the local interface in a real browser. Every agent's MCP config
// goes through here, so the options live in one place:
//
//   --browser msedge         the system Edge; no browser is downloaded
//   --isolated               the profile lives in memory: no cookies or
//                            sessions of the person, nothing left on disk
//   --allowed-origins        only the local API (which also serves the built
//                            interface) and the Vite dev server. Not a
//                            security boundary (redirects are not covered):
//                            scripts/hooks/guard-browser.mjs is the check
//   --output-dir             .playwright-mcp/ at the repository root,
//                            ignored by git
//
// The browser is visible (no --headless), so the person sees what the agent
// does. It never uses npx or a global install: only the copy verified by hash
// in package-lock.json runs.
//
// Usage: node scripts/playwright-mcp.mjs [extra playwright-mcp arguments]

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const cli = fileURLToPath(new URL("../node_modules/@playwright/mcp/cli.js", import.meta.url));
const outputDir = fileURLToPath(new URL("../.playwright-mcp/", import.meta.url));

const ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

export function serverArgs() {
  return [
    "--browser", "msedge",
    "--isolated",
    "--allowed-origins", ALLOWED_ORIGINS.join(";"),
    "--output-dir", outputDir,
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!existsSync(cli)) {
    console.error("The Playwright MCP server is not installed. Run `npm ci` in the repository root.");
    process.exit(1);
  }
  const child = spawn(process.execPath, [cli, ...serverArgs(), ...process.argv.slice(2)], { stdio: "inherit" });
  child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
}
