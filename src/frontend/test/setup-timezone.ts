// The browser's time zone in every test (design D-81, Determinismo): hours
// shown in the interface are those of Madrid whatever the machine or CI runs
// in. Node applies a change of process.env.TZ to Intl at once. The interface
// has no Node types, so process is reached through a minimal type.
const nodeProcess = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process;
nodeProcess.env.TZ = "Europe/Madrid";
