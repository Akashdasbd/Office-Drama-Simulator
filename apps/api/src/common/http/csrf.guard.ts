import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { safeEqual } from "../security/crypto.util";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const EXEMPT_PATHS = new Set([
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/forgot-password",
  "/api/v1/auth/reset-password",
  "/api/v1/auth/verify-email",
]);

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    if (SAFE_METHODS.has(request.method.toUpperCase())) {
      return true;
    }

    const authorization = request.headers.authorization;
    if (typeof authorization === "string" && authorization.toLowerCase().startsWith("bearer ")) {
      return true;
    }

    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    const hasAuthCookie = Boolean(cookies?.access_token || cookies?.refresh_token);
    if (!hasAuthCookie) {
      return true;
    }

    const normalizedPath = `/${request.baseUrl}${request.path}`.replace(/\/+/g, "/");
    if (EXEMPT_PATHS.has(normalizedPath)) {
      return true;
    }

    const csrfCookie = cookies?.csrf_token;
    const csrfHeader = request.headers["x-csrf-token"];
    const headerValue = Array.isArray(csrfHeader) ? csrfHeader[0] : csrfHeader;

    if (!csrfCookie || !headerValue || !safeEqual(csrfCookie, headerValue)) {
      throw new ForbiddenException("Invalid CSRF token");
    }

    return true;
  }
}
