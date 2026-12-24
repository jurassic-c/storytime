import { createMiddleware } from "hono/factory";

import { resolveBffPrincipal } from "../../application/resolve-bff-principal.js";
import type { BffSessionRepository } from "../../domain/ports/bff-session-repository.js";
import type { Clock } from "../../domain/ports/clock.js";
import type { Principal } from "../../domain/principal.js";
import { SystemClock } from "../auth/system-clock.js";

export type SessionVariables = {
  principal: Principal | null;
  sessionExpired: boolean;
};

const defaultSessionCookieName = "storytime_session";

export function createSessionMiddleware(options: {
  bffSessionRepository: BffSessionRepository;
  sessionCookieName?: string;
  clock?: Clock;
}) {
  const cookieName = options.sessionCookieName ?? defaultSessionCookieName;
  const clock = options.clock ?? new SystemClock();

  return createMiddleware<{ Variables: SessionVariables }>(async (c, next) => {
    const cookieHeader = c.req.header("cookie") ?? "";
    const sessionId = parseCookieValue(cookieHeader, cookieName);
    let principal: Principal | null = null;
    let sessionExpired = false;

    if (sessionId) {
      principal = await resolveBffPrincipal(
        { bffSessionRepository: options.bffSessionRepository, clock },
        sessionId,
      );
      if (!principal) {
        sessionExpired = true;
      }
    }

    c.set("principal", principal);
    c.set("sessionExpired", sessionExpired);
    await next();
  });
}

function parseCookieValue(cookieHeader: string, name: string): string | undefined {
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name) {
      return rest.join("=");
    }
  }
  return undefined;
}

export function requirePrincipal(
  getPrincipal: () => Principal | null,
): Response | null {
  if (!getPrincipal()) {
    return new Response(null, { status: 401 });
  }
  return null;
}