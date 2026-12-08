// PreToolUse hook: browser guardrails for the Playwright MCP (D-53).
//
// The agent uses a real browser to check the interface of the local
// application during apply and verify. It never browses external sites.
// The server's own --allowed-origins does not cover redirects and is not a
// security boundary, so this hook is the deterministic check.
//
// Blocks:
//   1. Any `url` that is not http(s) on localhost, 127.0.0.1 or [::1]
//      (about:blank is allowed). That includes file://, javascript:, data:,
//      other hosts and tricks like http://localhost@evil.example.
//   2. browser_run_code_unsafe, always: it runs arbitrary JavaScript in the
//      server's Node process (its own documentation calls it RCE-equivalent).
//      Checking the interface needs no more than navigate, snapshot, click,
//      resize, screenshot and evaluate (which runs inside the page).

import { pathToFileURL } from "node:url";
import { readEvent, toolName, toolInput, deny, allow } from "./lib.mjs";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** True if the agent may open this URL. */
export function isLocalUrl(raw) {
  if (raw.trim() === "about:blank") return true;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  return (url.protocol === "http:" || url.protocol === "https:") && LOCAL_HOSTS.has(url.hostname);
}

/** Returns the reason to block, or null to allow. Pure: easy to test. */
export function evaluate(tool, input) {
  if (/browser_run_code_unsafe$/.test(tool)) {
    return "browser_run_code_unsafe runs arbitrary code in the Playwright server process. Check the interface with navigate, snapshot, click, resize, screenshot or evaluate instead.";
  }
  const url = input.url;
  if (typeof url === "string" && url.length > 0 && !isLocalUrl(url)) {
    return `${url} is not the local application. The browser only opens http://localhost, http://127.0.0.1 or http://[::1]; never external sites or file://.`;
  }
  return null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const event = readEvent();
  const reason = evaluate(toolName(event), toolInput(event));
  if (reason) deny(reason);
  allow();
}
