// The only place that calls the API (D-49). Paths are relative: the interface
// and the API share an origin (D-30), and in development Vite forwards /api.

export type Availability = "available" | "unavailable";

/** Asks GET /api/v1/health. Any error answer or network failure means unavailable. */
export async function fetchAvailability(signal?: AbortSignal): Promise<Availability> {
  try {
    const res = await fetch("/api/v1/health", { headers: { Accept: "application/json" }, signal: signal ?? null });
    return res.ok ? "available" : "unavailable";
  } catch {
    return "unavailable";
  }
}
