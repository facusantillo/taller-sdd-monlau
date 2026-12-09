import { test } from "node:test";
import assert from "node:assert/strict";
import { MESSAGES, belongsToRepo, parseWindowsListeners, selectTargets } from "./stop-dev.mjs";

const ROOT = "C:\\Repos\\Monlau\\taller-sdd-monlau\\";
const TSX = "C:\\Program Files\\nodejs\\node.exe --require C:\\Repos\\Monlau\\taller-sdd-monlau\\node_modules\\tsx\\dist\\preflight.cjs main.ts";
const VITE = '"node" C:\\Repos\\Monlau\\taller-sdd-monlau\\node_modules\\vite\\bin\\vite.js';
const OTHER = "node C:\\Projects\\another-app\\server.js";

test("a process belongs to the repo when its command line points into the folder, whatever the slashes or case", () => {
  assert.equal(belongsToRepo(TSX, ROOT), true);
  assert.equal(belongsToRepo(VITE.toLowerCase(), "C:/Repos/Monlau/taller-sdd-monlau"), true);
  assert.equal(belongsToRepo(OTHER, ROOT), false);
  assert.equal(belongsToRepo("", ROOT), false);
  assert.equal(belongsToRepo(undefined, ROOT), false);
});

test("a sibling folder with the same prefix is not the repo", () => {
  assert.equal(belongsToRepo("node C:\\Repos\\Monlau\\taller-sdd-monlau-harness\\x.js", ROOT), false);
  assert.equal(belongsToRepo("node C:\\Repos\\Monlau\\otro\\x.js", ROOT), false);
});

test("selectTargets stops the repo's servers once per PID and only reports the foreign ones", () => {
  const { targets, foreign } = selectTargets(
    [
      { port: 3000, pid: 16388, commandLine: TSX },
      { port: 3000, pid: 16388, commandLine: TSX }, // IPv4 and IPv6
      { port: 5173, pid: 14364, commandLine: VITE },
      { port: 5173, pid: 999, commandLine: OTHER },
    ],
    ROOT,
  );
  assert.deepEqual(targets.map((t) => [t.pid, t.ports]), [[16388, [3000]], [14364, [5173]]]);
  assert.deepEqual(foreign.map((f) => f.pid), [999]);
});

test("parseWindowsListeners reads one object, a list, or nothing", () => {
  assert.deepEqual(parseWindowsListeners(""), []);
  assert.deepEqual(parseWindowsListeners('{"port":3000,"pid":12,"commandLine":"node a"}'), [
    { port: 3000, pid: 12, commandLine: "node a" },
  ]);
  assert.equal(parseWindowsListeners('[{"port":3000,"pid":1},{"port":5173,"pid":2,"commandLine":null}]').length, 2);
  assert.equal(parseWindowsListeners('[{"port":5173,"pid":2,"commandLine":null}]')[0].commandLine, "");
});

test("the messages say what is stopped and never touch a foreign server", () => {
  assert.match(MESSAGES.stopping({ pid: 12, ports: [3000] }), /PID 12 \(puerto 3000\)/);
  assert.match(MESSAGES.foreign({ port: 5173, pid: 999, commandLine: OTHER }), /No lo toco/);
});

test("the final message names only the ports it freed", () => {
  assert.equal(MESSAGES.free([3000]), "Puerto 3000 libre.");
  assert.equal(MESSAGES.free([3000, 5173]), "Puertos 3000 y 5173 libres.");
});
