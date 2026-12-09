// Check: OpenSpec understands every rule and every guidance entry of
// openspec/config.yaml.
//
// A rule written in a shape the CLI does not accept is silently dropped: the
// CLI prints a warning and ignores the whole list (all the rules of that
// artifact, all the guidance of that operation). `openspec validate` does not
// look at config.yaml, so nothing failed when it happened (FAIL-0009).
//
// Instead of parsing the YAML here (and guessing how OpenSpec reads it), ask
// the consumer: copy config.yaml into a throwaway project, create an empty
// change and run `openspec instructions <id> --json` for every artifact in
// `rules` and every operation in `operations`. Any warning fails the check,
// and every operation must come back with its guidance.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CONFIG = "openspec/config.yaml";
const CLI = fileURLToPath(new URL("../node_modules/@fission-ai/openspec/bin/openspec.js", import.meta.url));

/** The keys right under a top-level section, e.g. the artifacts of `rules:`. */
export function sectionKeys(configText, section) {
  const lines = configText.replaceAll("\r\n", "\n").split("\n");
  const start = lines.findIndex((l) => l === `${section}:`);
  if (start === -1) return [];
  const keys = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break; // next top-level section
    const match = /^ {2}([A-Za-z][\w-]*):\s*$/.exec(line);
    if (match) keys.push(match[1]);
  }
  return keys;
}

/** The CLI warnings that mean part of config.yaml was ignored. */
export function configWarnings(stderr) {
  return stderr
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /must be an array|ignoring/i.test(l));
}

function openspec(cwd, args) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", timeout: 30_000 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = readFileSync(CONFIG, "utf8");
  const artifacts = sectionKeys(config, "rules");
  const operations = sectionKeys(config, "operations");
  const dir = mkdtempSync(join(tmpdir(), "openspec-config-"));
  const problems = [];
  try {
    mkdirSync(join(dir, "openspec", "specs"), { recursive: true });
    mkdirSync(join(dir, "openspec", "changes"), { recursive: true });
    writeFileSync(join(dir, CONFIG), config);
    const created = openspec(dir, ["new", "change", "config-probe"]);
    if (created.status !== 0) {
      console.error(`Could not create a probe change with the OpenSpec CLI:\n${created.stderr || created.stdout}`);
      process.exit(1);
    }
    for (const id of [...artifacts, ...operations]) {
      const result = openspec(dir, ["instructions", id, "--change", "config-probe", "--json"]);
      for (const warning of configWarnings(result.stderr ?? "")) problems.push(`${id}: ${warning}`);
      if (operations.includes(id)) {
        let guidance;
        try {
          guidance = JSON.parse(result.stdout).operationGuidance;
        } catch {
          guidance = undefined;
        }
        if (!Array.isArray(guidance) || guidance.length === 0) {
          problems.push(`${id}: \`openspec instructions ${id}\` returned no operationGuidance.`);
        }
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  // The same warning shows up once per command: report it once.
  const unique = [...new Set(problems.map((p) => p.replace(/^\w[\w-]*: (?=.*must be an array)/, "")))];
  if (unique.length) {
    console.error("OpenSpec ignores part of openspec/config.yaml:");
    for (const p of unique) console.error(`  - ${p}`);
    console.error('Write each rule and guidance entry as plain text: an unquoted ": " turns it into a key/value pair.');
    process.exit(1);
  }
  console.log(`OpenSpec reads the whole config: rules for ${artifacts.join(", ")}; guidance for ${operations.join(", ")}.`);
}
