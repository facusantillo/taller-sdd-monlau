// Shared helpers for agent hooks.
//
// A hook receives a JSON event on stdin. Claude Code sends
// { tool_name, tool_input: { file_path, content, old_string, new_string, command } }.
// GitHub Copilot reads the same hooks from .claude/settings.json; its payload
// may carry the tool arguments under `toolArgs` (an object or a JSON string),
// so every reader below accepts both shapes.
//
// To block a tool call, a hook exits with code 2 and explains why on stderr:
// both Claude Code and Copilot show that reason to the agent.

import { readFileSync } from "node:fs";

export function readEvent() {
  let raw = "";
  try {
    raw = readFileSync(0, "utf8");
  } catch {
    return {};
  }
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function toolName(event) {
  return String(event.tool_name ?? event.toolName ?? "");
}

export function toolInput(event) {
  if (event.tool_input && typeof event.tool_input === "object") return event.tool_input;
  const args = event.toolArgs ?? event.tool_args;
  if (args && typeof args === "object") return args;
  if (typeof args === "string") {
    try {
      return JSON.parse(args);
    } catch {
      return {};
    }
  }
  return {};
}

/** Every file path the tool call touches, normalised to forward slashes. */
export function targetPaths(input) {
  const paths = [input.file_path, input.filePath, input.path, input.notebook_path]
    .filter((p) => typeof p === "string" && p.length > 0);
  if (Array.isArray(input.edits)) {
    for (const e of input.edits) if (typeof e?.file_path === "string") paths.push(e.file_path);
  }
  return paths.map((p) => p.replaceAll("\\", "/"));
}

/** The text the tool call would write (new content or replacement strings). */
export function newText(input) {
  const parts = [input.content, input.new_string, input.newString, input.new_str];
  if (Array.isArray(input.edits)) {
    for (const e of input.edits) parts.push(e?.new_string, e?.newString);
  }
  return parts.filter((p) => typeof p === "string").join("\n");
}

export function command(input) {
  return String(input.command ?? input.cmd ?? "");
}

export function deny(reason) {
  process.stderr.write(`Blocked by repository hook: ${reason}\n`);
  process.exit(2);
}

export function allow() {
  process.exit(0);
}
