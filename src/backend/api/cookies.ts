import type { CookieOptions, Request, Response } from "express";

/** Name of the session cookie (D-58). */
export const SESSION_COOKIE = "session";

/** 30 days, renewed on every request with a valid session (D-30, D-58). */
export const SESSION_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Out of reach of the page's JavaScript, only over HTTPS (browsers treat
 * localhost as secure) and not sent by other sites on POST or DELETE.
 */
const ATTRIBUTES: CookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/" };

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, { ...ATTRIBUTES, maxAge: SESSION_COOKIE_MAX_AGE_MS });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, ATTRIBUTES);
}

/**
 * The value of the session cookie, read from the Cookie header. Only one
 * cookie is needed, so no cookie-parser dependency (D-58).
 */
export function readSessionCookie(req: Request): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== SESSION_COOKIE) continue;
    const value = part.slice(separator + 1).trim();
    return value === "" ? undefined : value;
  }
  return undefined;
}
