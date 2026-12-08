import type { RequestHandler, Response } from "express";
import type { Authenticate } from "../application/authenticate.js";
import type { Profile } from "../domain/accounts.js";
import { readSessionCookie, setSessionCookie } from "./cookies.js";
import { sendError } from "./errors.js";

/** What requireSession leaves for the handlers in res.locals.session. */
export interface SessionLocals {
  profile: Profile;
  tokenHash: string;
}

export function currentSession(res: Response): SessionLocals {
  return res.locals.session as SessionLocals;
}

/**
 * Middleware for every route that requires a session (D-56): mount it on each
 * protected route, so an unknown path still answers 404. Without a valid
 * session it answers 401 UNAUTHENTICATED; with one, it renews the cookie for
 * another 30 days (D-58) and leaves the person in res.locals.session.
 */
export function requireSession(authenticate: Authenticate): RequestHandler {
  return async (req, res, next) => {
    const token = readSessionCookie(req);
    const result = token ? await authenticate(token) : { kind: "unauthenticated" as const };
    if (result.kind !== "ok") {
      sendError(res, 401, "UNAUTHENTICATED", "Tienes que iniciar sesión.");
      return;
    }
    setSessionCookie(res, token!);
    const locals: SessionLocals = { profile: result.profile, tokenHash: result.tokenHash };
    res.locals.session = locals;
    next();
  };
}
