import type { Context } from "hono";

export function setSessionCookie(
  c: Context,
  options: {
    cookieName: string;
    sessionId: string;
    maxAgeSeconds: number;
    secure: boolean;
  },
): void {
  const segments = [
    `${options.cookieName}=${options.sessionId}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${options.maxAgeSeconds}`,
  ];
  if (options.secure) {
    segments.push("Secure");
  }
  c.header("Set-Cookie", segments.join("; "));
}

export function clearSessionCookie(
  c: Context,
  options: {
    cookieName: string;
    secure: boolean;
  },
): void {
  const segments = [
    `${options.cookieName}=`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (options.secure) {
    segments.push("Secure");
  }
  c.header("Set-Cookie", segments.join("; "));
}

export function parseSessionCookie(
  cookieHeader: string,
  cookieName: string,
): string | undefined {
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === cookieName) {
      const value = rest.join("=");
      return value.length > 0 ? value : undefined;
    }
  }
  return undefined;
}