// The only place that calls the API (D-49). Paths are relative: the interface
// and the API share an origin (D-30), and in development Vite forwards /api.
// Every answer becomes a typed result, so the screens never read HTTP codes
// (D-64). The session travels in an httpOnly cookie the page cannot read.

export type Availability = "available" | "unavailable";

export type Role = "MEMBER" | "MANAGER";

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}

export type ProfileResult = { kind: "ok"; profile: Profile } | { kind: "unauthenticated" } | { kind: "unavailable" };

export type LoginResult =
  | { kind: "ok"; profile: Profile }
  | { kind: "invalid-credentials" }
  | { kind: "throttled"; retryAfterSeconds: number }
  | { kind: "unavailable" };

export type LogoutResult = { kind: "ok" } | { kind: "unauthenticated" } | { kind: "unavailable" };

/** The block of the login limit lasts 15 minutes (D-59): used if Retry-After cannot be read. */
const DEFAULT_RETRY_AFTER_SECONDS = 900;

const JSON_ACCEPT = { Accept: "application/json" };

/** fetch that answers undefined on a network failure instead of throwing. */
async function send(path: string, init: RequestInit): Promise<Response | undefined> {
  try {
    return await fetch(path, init);
  } catch {
    return undefined;
  }
}

/** Asks GET /api/v1/health. Any error answer or network failure means unavailable. */
export async function fetchAvailability(signal?: AbortSignal): Promise<Availability> {
  const res = await send("/api/v1/health", { headers: JSON_ACCEPT, signal: signal ?? null });
  return res?.ok ? "available" : "unavailable";
}

/** GET /api/v1/me: who owns the current session, if anyone. */
export async function getProfile(signal?: AbortSignal): Promise<ProfileResult> {
  const res = await send("/api/v1/me", { method: "GET", headers: JSON_ACCEPT, signal: signal ?? null });
  if (res?.status === 200) return { kind: "ok", profile: (await res.json()) as Profile };
  if (res?.status === 401) return { kind: "unauthenticated" };
  return { kind: "unavailable" };
}

/** POST /api/v1/session: logs in; the API sets the session cookie. */
export async function login(credentials: { email: string; password: string }): Promise<LoginResult> {
  const res = await send("/api/v1/session", {
    method: "POST",
    headers: { ...JSON_ACCEPT, "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  if (res?.status === 200) return { kind: "ok", profile: (await res.json()) as Profile };
  if (res?.status === 400 || res?.status === 401) return { kind: "invalid-credentials" };
  if (res?.status === 429) {
    const seconds = Number(res.headers.get("Retry-After"));
    return {
      kind: "throttled",
      retryAfterSeconds: Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_RETRY_AFTER_SECONDS,
    };
  }
  return { kind: "unavailable" };
}

/** DELETE /api/v1/session: ends the current session; the API clears the cookie. */
export async function logout(): Promise<LogoutResult> {
  const res = await send("/api/v1/session", { method: "DELETE", headers: JSON_ACCEPT });
  if (res?.status === 204) return { kind: "ok" };
  if (res?.status === 401) return { kind: "unauthenticated" };
  return { kind: "unavailable" };
}
