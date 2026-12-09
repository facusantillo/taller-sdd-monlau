// `npm run stop`: stops the app servers of this repository that are still
// listening on the API and interface ports (FAIL-0011, FAIL-0016).
//
// A server started in the background (`npm run dev`, `npm start`,
// `npm run e2e:db -- run …`) and stopped by killing only its top process
// leaves `tsx` and Vite running on Windows: children do not die with their
// parent. This finds whatever listens on 3000 and 5173, keeps only the
// processes whose command line points into this repository (never a server
// of someone else), stops each with its whole process tree and checks that
// the ports are free.
//
// Only Node built-in modules. Windows reads the listeners with PowerShell;
// Linux and macOS with lsof and ps.

import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

export const PORTS = [3000, 5173];

// What people read is in Spanish (AGENTS.md).
export const MESSAGES = {
  nothing: `No hay ningún servidor de este repositorio escuchando en ${PORTS.join(" ni ")}.`,
  stopping: (t) => `Parando el PID ${t.pid} (puerto ${t.ports.join(", ")}) y sus procesos hijos…`,
  foreign: (l) =>
    `El puerto ${l.port} lo usa el PID ${l.pid}, que no es de este repositorio. No lo toco: ${l.commandLine || "(sin línea de comandos)"}`,
  stillBusy: (ports) => `Siguen ocupados: ${ports.join(", ")}. Revisa los procesos a mano.`,
  free: (ports) => (ports.length === 1 ? `Puerto ${ports[0]} libre.` : `Puertos ${ports.join(" y ")} libres.`),
};

const normalise = (s) => (s ?? "").replaceAll("\\", "/").replace(/\/+$/, "").toLowerCase();

/** Whether a process command line points into the repository folder. */
export function belongsToRepo(commandLine, root) {
  const line = normalise(commandLine);
  const dir = normalise(root);
  // With the separator, so a sibling folder that shares the prefix
  // (taller-sdd-monlau-harness next to taller-sdd-monlau) does not count.
  return Boolean(line && dir && line.includes(`${dir}/`));
}

/**
 * Splits the listeners into the processes to stop (one entry per PID, with
 * its ports) and the foreign ones, which are only reported.
 * A listener is { port, pid, commandLine }.
 */
export function selectTargets(listeners, root) {
  const targets = new Map();
  const foreign = [];
  for (const l of listeners) {
    if (!belongsToRepo(l.commandLine, root)) {
      if (!foreign.some((f) => f.pid === l.pid)) foreign.push(l);
      continue;
    }
    const t = targets.get(l.pid) ?? { pid: l.pid, commandLine: l.commandLine, ports: [] };
    if (!t.ports.includes(l.port)) t.ports.push(l.port);
    targets.set(l.pid, t);
  }
  return { targets: [...targets.values()], foreign };
}

/** Parses the JSON that PowerShell's ConvertTo-Json prints: one object, a list or nothing. */
export function parseWindowsListeners(json) {
  const text = (json ?? "").trim();
  if (!text) return [];
  const data = JSON.parse(text);
  return (Array.isArray(data) ? data : [data]).map((d) => ({
    port: Number(d.port),
    pid: Number(d.pid),
    commandLine: d.commandLine ?? "",
  }));
}

// Real implementations, used only when the script runs.

const WINDOWS_LISTENERS =
  `Get-NetTCPConnection -State Listen -LocalPort ${PORTS.join(",")} -ErrorAction SilentlyContinue | ` +
  "ForEach-Object { $p = Get-CimInstance Win32_Process -Filter \"ProcessId=$($_.OwningProcess)\"; " +
  "[pscustomobject]@{ port = $_.LocalPort; pid = $_.OwningProcess; commandLine = $p.CommandLine } } | " +
  "ConvertTo-Json -Compress";

function listListeners() {
  if (process.platform === "win32") {
    const r = spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", WINDOWS_LISTENERS], {
      encoding: "utf8",
    });
    return parseWindowsListeners(r.stdout);
  }
  const listeners = [];
  for (const port of PORTS) {
    const r = spawnSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"], { encoding: "utf8" });
    for (const pid of (r.stdout ?? "").split(/\s+/).filter(Boolean)) {
      const ps = spawnSync("ps", ["-o", "command=", "-p", pid], { encoding: "utf8" });
      listeners.push({ port, pid: Number(pid), commandLine: (ps.stdout ?? "").trim() });
    }
  }
  return listeners;
}

function killTree(pid) {
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  try {
    process.kill(pid, "SIGTERM");
  } catch {
    // Already gone.
  }
}

async function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const log = (m) => process.stdout.write(`[stop] ${m}\n`);
  const { targets, foreign } = selectTargets(listListeners(), root);
  for (const f of foreign) log(MESSAGES.foreign(f));
  if (!targets.length) {
    log(MESSAGES.nothing);
    return 0;
  }
  for (const t of targets) {
    log(MESSAGES.stopping(t));
    killTree(t.pid);
  }
  // Give the tree a moment to release the sockets.
  await new Promise((r) => setTimeout(r, 1000));
  const left = selectTargets(listListeners(), root).targets.flatMap((t) => t.ports);
  if (left.length) {
    log(MESSAGES.stillBusy(left));
    return 1;
  }
  log(MESSAGES.free(targets.flatMap((t) => t.ports).sort((a, b) => a - b)));
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main();
}
