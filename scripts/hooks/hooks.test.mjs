// Tests for the agent hooks. Run with: node --test "scripts/hooks/*.test.mjs"
//
// A guardrail that is never seen blocking something proves nothing. These
// tests run each hook end to end (JSON on stdin, exit code out) with the
// payload shapes of Claude Code and of GitHub Copilot.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const dir = fileURLToPath(new URL(".", import.meta.url));

function run(script, event) {
  const r = spawnSync(process.execPath, [`${dir}${script}`], {
    input: JSON.stringify(event),
    encoding: "utf8",
  });
  return { code: r.status, stderr: r.stderr };
}

const claude = (tool_name, tool_input) => ({ tool_name, tool_input });
const copilot = (toolName, args) => ({ toolName, toolArgs: JSON.stringify(args) });

const UNSIGNED = "## Firma\n- Firmado por: <!-- nombre -->\n- Fecha:\n";
const SIGNED = "## Firma\n- Firmado por: Ana García\n- Fecha: 2026-12-08\n";

test("files: blocks writing under an archived change", () => {
  const r = run("guard-files.mjs", claude("Edit", {
    file_path: "openspec/changes/archive/2026-12-08-export/tasks.md", old_string: "a", new_string: "b",
  }));
  assert.equal(r.code, 2);
  assert.match(r.stderr, /immutable/);
});

test("files: allows writing an active change", () => {
  const r = run("guard-files.mjs", claude("Write", { file_path: "openspec/changes/export/tasks.md", content: "- [ ] 1.1 test" }));
  assert.equal(r.code, 0);
});

test("files: blocks reading .env, also with Windows paths", () => {
  assert.equal(run("guard-files.mjs", claude("Read", { file_path: "C:\\repo\\.env" })).code, 2);
  assert.equal(run("guard-files.mjs", claude("Read", { file_path: "backend/.env.local" })).code, 2);
});

test("files: allows .env.example", () => {
  assert.equal(run("guard-files.mjs", claude("Write", { file_path: ".env.example", content: "DATABASE_URL=" })).code, 0);
});

test("files: blocks searching .env with Grep, by path or by glob", () => {
  assert.equal(run("guard-files.mjs", claude("Grep", { pattern: "TOKEN", path: "C:\\repo\\.env" })).code, 2);
  assert.equal(run("guard-files.mjs", claude("Grep", { pattern: "TOKEN", glob: "**/.env*" })).code, 2);
  assert.equal(run("guard-files.mjs", claude("Grep", { pattern: "TOKEN", glob: "*.ts" })).code, 0);
  assert.equal(run("guard-files.mjs", claude("Grep", { pattern: "TOKEN", glob: ".env.example" })).code, 0);
  assert.equal(run("guard-files.mjs", claude("Grep", { pattern: "TOKEN", path: "src" })).code, 0);
});

test("files: blocks signing VALIDATION.md, allows drafting it", () => {
  const path = "openspec/changes/export/VALIDATION.md";
  assert.equal(run("guard-files.mjs", claude("Write", { file_path: path, content: SIGNED })).code, 2);
  assert.equal(run("guard-files.mjs", claude("Write", { file_path: path, content: UNSIGNED })).code, 0);
  assert.equal(run("guard-files.mjs", claude("Edit", {
    file_path: path, old_string: "- [ ] Confirmo que he revisado", new_string: "- [x] Confirmo que he revisado",
  })).code, 2);
});

test("files: blocks ticking the [MANUAL] validation task", () => {
  const r = run("guard-files.mjs", claude("Edit", {
    file_path: "openspec/changes/export/tasks.md",
    old_string: "- [ ] [MANUAL] Validación registrada",
    new_string: "- [x] [MANUAL] Validación registrada",
  }));
  assert.equal(r.code, 2);
});

test("files: allows ticking an ordinary task", () => {
  const r = run("guard-files.mjs", claude("Edit", {
    file_path: "openspec/changes/export/tasks.md", old_string: "- [ ] 2.1 Test", new_string: "- [x] 2.1 Test",
  }));
  assert.equal(r.code, 0);
});

test("files: understands the Copilot payload shape", () => {
  assert.equal(run("guard-files.mjs", copilot("edit", { filePath: "openspec/changes/archive/x/spec.md", newString: "x" })).code, 2);
  assert.equal(run("guard-files.mjs", copilot("edit", { filePath: "src/app.ts", newString: "x" })).code, 0);
});

test("files: an empty or broken payload is allowed, not a crash", () => {
  const r = spawnSync(process.execPath, [`${dir}guard-files.mjs`], { input: "not json", encoding: "utf8" });
  assert.equal(r.status, 0);
});

for (const cmd of [
  "git push origin main",
  "git push --force",
  "git commit -m wip --no-verify",
  "git reset --hard HEAD~1",
  "git clean -fd",
  "rm -rf node_modules",
  "rm -fr dist",
  "cat .env",
  "cp .env.example .env",
  "npx prettier --check src/backend/api/app.ts",
  "npm test && npx tsc --noEmit",
  "npm exec prettier -- --check .",
  "npm x eslint .",
]) {
  test(`bash: blocks \`${cmd}\``, () => {
    assert.equal(run("guard-bash.mjs", claude("Bash", { command: cmd })).code, 2);
  });
}

for (const cmd of [
  "git status",
  "git commit -m 'feat: export'",
  "npm test",
  "rm dist/old.js",
  "cat .env.example",
  "openspec archive export-csv",
  "npx --no-install openspec list",
  "npx --no-install lefthook run pre-commit",
  "npx --no skills add mattpocock/skills --skill grill-me",
  "git log --grep npx",
]) {
  test(`bash: allows \`${cmd}\``, () => {
    assert.equal(run("guard-bash.mjs", claude("Bash", { command: cmd })).code, 0);
  });
}

// On Windows the same guardrails have to hold in PowerShell and cmd syntax,
// and for the other ways of calling git.
for (const cmd of [
  "git -C . push",
  "git --no-pager push origin main",
  "git.exe push origin main",
  '& "C:\\Program Files\\Git\\cmd\\git.exe" push',
  "npm test; git push",
  "cmd /c \"npm test && git push\"",
  "Start-Process git -ArgumentList push",
  "git -c user.name=x commit -m wip --no-verify",
  "git -C . reset --hard",
  "git -C . clean -fd",
  "Remove-Item -Recurse -Force node_modules",
  "Remove-Item dist -force -recurse",
  "rm -r -fo dist",
  "ri -Recurse -Force .\\dist",
  "rm -r -f dist",
  "rm --recursive --force dist",
  "cmd /c rmdir /s /q node_modules",
  "rd /S /Q dist",
  "del /s /q *.js",
  "Get-Content .env",
  "cmd /c type .env",
  "npx.cmd prettier --write .",
  'cmd /c "npx prettier --check ."',
  "npm test; npx vitest",
]) {
  test(`powershell/cmd: blocks \`${cmd}\``, () => {
    assert.equal(run("guard-bash.mjs", claude("PowerShell", { command: cmd })).code, 2);
  });
}

for (const cmd of [
  "git -C docs status",
  "git log --grep push",
  "Remove-Item dist\\old.js",
  "del dist\\old.js",
  "Get-ChildItem -Recurse -Force",
  "Get-Content .env.example",
  "npm start",
  "npx --no-install openspec validate --all",
  'cmd /c "npx --no-install openspec list"',
]) {
  test(`powershell/cmd: allows \`${cmd}\``, () => {
    assert.equal(run("guard-bash.mjs", claude("PowerShell", { command: cmd })).code, 0);
  });
}

// The Playwright MCP drives a real browser. It may only open the local
// application, and never run arbitrary code in the server process.
const pw = (tool) => `mcp__playwright__${tool}`;

for (const url of [
  "https://example.com",
  "http://example.com:3000/",
  "file:///C:/Windows/win.ini",
  "FILE:///etc/passwd",
  "http://localhost@evil.example/",
  "http://localhost.evil.example:3000/",
  "javascript:alert(1)",
  "data:text/html,<h1>x</h1>",
  "localhost:3000",
]) {
  test(`browser: blocks navigating to ${url}`, () => {
    const r = run("guard-browser.mjs", claude(pw("browser_navigate"), { url }));
    assert.equal(r.code, 2);
    assert.match(r.stderr, /local/);
  });
}

test("browser: blocks opening an external URL in a new tab", () => {
  assert.equal(run("guard-browser.mjs", claude(pw("browser_tabs"), { action: "new", url: "https://example.com" })).code, 2);
});

test("browser: always blocks browser_run_code_unsafe, even on localhost", () => {
  const r = run("guard-browser.mjs", claude(pw("browser_run_code_unsafe"), {
    code: "async (page) => { await page.goto('http://localhost:3000'); }",
  }));
  assert.equal(r.code, 2);
  assert.match(r.stderr, /browser_run_code_unsafe/);
  assert.equal(run("guard-browser.mjs", claude(pw("browser_run_code_unsafe"), { filename: "x.js" })).code, 2);
});

for (const url of [
  "http://localhost:3000/",
  "http://127.0.0.1:5173/gastos/nuevo",
  "http://[::1]:3000/",
  "https://localhost:3000/",
  "about:blank",
]) {
  test(`browser: allows navigating to ${url}`, () => {
    assert.equal(run("guard-browser.mjs", claude(pw("browser_navigate"), { url })).code, 0);
  });
}

test("browser: allows tools without a URL", () => {
  assert.equal(run("guard-browser.mjs", claude(pw("browser_snapshot"), {})).code, 0);
  assert.equal(run("guard-browser.mjs", claude(pw("browser_resize"), { width: 360, height: 740 })).code, 0);
  assert.equal(run("guard-browser.mjs", claude(pw("browser_tabs"), { action: "list" })).code, 0);
});

test("browser: understands the Copilot payload shape", () => {
  assert.equal(run("guard-browser.mjs", copilot("browser_navigate", { url: "https://example.com" })).code, 2);
  assert.equal(run("guard-browser.mjs", copilot("browser_navigate", { url: "http://localhost:3000/" })).code, 0);
  assert.equal(run("guard-browser.mjs", copilot("browser_run_code_unsafe", { code: "1" })).code, 2);
});

// A hook only runs if its matcher names the tool. On Windows, Claude Code runs
// shell commands with its PowerShell tool, Monitor runs a shell command in the
// background, and Grep reads file contents too:
// a matcher that forgets them leaves the guardrail open (found on 2026-12-08,
// when `git push` through PowerShell reached git without any hook).
const settings = JSON.parse(readFileSync(`${dir}../../.claude/settings.json`, "utf8"));

function toolsGuardedBy(script) {
  return (tool) => settings.hooks.PreToolUse.some((entry) =>
    new RegExp(`^(?:${entry.matcher})$`).test(tool) &&
    entry.hooks.some((h) => h.command.includes(script)));
}

for (const [script, tools] of [
  ["guard-bash.mjs", ["Bash", "PowerShell", "Monitor"]],
  ["guard-files.mjs", ["Read", "Grep", "Edit", "Write", "MultiEdit", "NotebookEdit"]],
  ["guard-browser.mjs", [pw("browser_navigate"), pw("browser_tabs"), pw("browser_run_code_unsafe")]],
]) {
  for (const tool of tools) {
    test(`settings: ${script} runs for the ${tool} tool`, () => {
      assert.ok(toolsGuardedBy(script)(tool), `.claude/settings.json does not send ${tool} to ${script}`);
    });
  }
}
