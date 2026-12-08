// Tests for the Playwright MCP entry point (D-53). Run with: npm run test:harness
//
// The server's options live in one place (scripts/playwright-mcp.mjs) and
// every agent must go through it. These tests fail if an option drifts or if
// an agent's MCP config starts the server some other way.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { serverArgs } from "./playwright-mcp.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(resolve(root, path), "utf8");

/** JSON with comments and trailing commas (.vscode/mcp.json, opencode.jsonc). */
function parseJsonc(text) {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === "\\") out += text[++i];
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
      out += c;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2) + 1;
    } else {
      out += c;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

function option(args, name) {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

test("uses the system Edge, with the profile in memory", () => {
  const args = serverArgs();
  assert.equal(option(args, "--browser"), "msedge");
  assert.ok(args.includes("--isolated"));
});

test("the browser is visible: no --headless", () => {
  assert.ok(!serverArgs().includes("--headless"));
});

test("output files go to .playwright-mcp/ at the repository root", () => {
  assert.equal(resolve(option(serverArgs(), "--output-dir")), resolve(root, ".playwright-mcp"));
});

test("the browser may only request the local API and frontend", () => {
  const origins = option(serverArgs(), "--allowed-origins")?.split(";") ?? [];
  assert.ok(origins.includes("http://localhost:3000"), "the API (and the built interface)");
  assert.ok(origins.includes("http://localhost:5173"), "the Vite dev server");
  for (const origin of origins) {
    const url = new URL(origin);
    assert.equal(url.protocol, "http:", origin);
    assert.ok(LOCAL_HOSTS.has(url.hostname), `${origin} is not local`);
    assert.equal(url.origin, origin, `${origin} must be a bare origin`);
  }
});

const servers = {
  ".mcp.json": () => JSON.parse(read(".mcp.json")).mcpServers.playwright,
  ".vscode/mcp.json": () => parseJsonc(read(".vscode/mcp.json")).servers.playwright,
  "opencode.jsonc": () => parseJsonc(read("opencode.jsonc")).mcp.servers.playwright,
};

for (const [file, get] of Object.entries(servers)) {
  test(`${file} starts playwright through scripts/playwright-mcp.mjs`, () => {
    const server = get();
    assert.ok(server, `${file} does not register a "playwright" server`);
    const command = [server.command, ...(server.args ?? [])].flat();
    assert.equal(command[0], "node");
    assert.match(String(command[1]), /scripts\/playwright-mcp\.mjs$/);
    assert.doesNotMatch(JSON.stringify(server), /npx|@playwright\/mcp/);
  });
}

test("opencode.jsonc denies browser_run_code_unsafe and exposes the tools one by one", () => {
  const config = parseJsonc(read("opencode.jsonc"));
  assert.ok(config.permissions.some((rule) =>
    rule.action === "playwright_browser_run_code_unsafe" && rule.resource === "*" && rule.effect === "deny"));
  assert.equal(config.mcp.servers.playwright.codemode, false);
});

test(".gitignore ignores the output folder", () => {
  assert.ok(read(".gitignore").split(/\r?\n/).includes(".playwright-mcp/"));
});
