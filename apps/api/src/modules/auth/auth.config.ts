import type { CookieOptions } from "express";

export interface AuthConfig {
  accessSecret: string;
  accessTtl: string;
  refreshTtl: string;
  cookieDomain: string;
  cookieSecure: boolean;
  cookieSameSite: "lax" | "strict" | "none";
  verificationTtlMs: number;
  resetTtlMs: number;
}

export function cookieOptions(
  authConfig: AuthConfig,
  maxAgeMs: number,
  httpOnly: boolean,
): CookieOptions {
  return {
    domain: authConfig.cookieDomain === "localhost" ? undefined : authConfig.cookieDomain,
    httpOnly,
    secure: authConfig.cookieSecure,
    sameSite: authConfig.cookieSameSite,
    path: "/",
    maxAge: maxAgeMs,
  };
}
