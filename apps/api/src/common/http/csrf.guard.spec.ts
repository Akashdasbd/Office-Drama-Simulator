import type { ExecutionContext } from "@nestjs/common";
import { CsrfGuard } from "./csrf.guard";

function contextFor(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function request(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    method: "POST",
    baseUrl: "/api/v1/auth",
    path: "/login",
    headers: {},
    cookies: {},
    ...overrides,
  };
}

describe("CsrfGuard", () => {
  const guard = new CsrfGuard();

  it("allows safe methods", () => {
    expect(guard.canActivate(contextFor(request({ method: "GET" })))).toBe(true);
  });

  it("allows bearer-authenticated requests", () => {
    expect(
      guard.canActivate(
        contextFor(request({ headers: { authorization: "Bearer token" }, cookies: { refresh_token: "x" } })),
      ),
    ).toBe(true);
  });

  it("allows requests without auth cookies", () => {
    expect(guard.canActivate(contextFor(request()))).toBe(true);
  });

  it("allows exempt auth endpoints", () => {
    expect(
      guard.canActivate(contextFor(request({ cookies: { refresh_token: "x" } }))),
    ).toBe(true);
  });

  it("rejects cookie-authenticated mutations without a CSRF token", () => {
    expect(() =>
      guard.canActivate(
        contextFor(request({ baseUrl: "/api/v1/organizations", path: "/", cookies: { refresh_token: "x" } })),
      ),
    ).toThrow("Invalid CSRF token");
  });

  it("requires CSRF for cookie-authenticated refresh", () => {
    expect(() =>
      guard.canActivate(
        contextFor(request({ baseUrl: "/api/v1/auth", path: "/refresh", cookies: { refresh_token: "x" } })),
      ),
    ).toThrow("Invalid CSRF token");

    expect(
      guard.canActivate(
        contextFor(
          request({
            baseUrl: "/api/v1/auth",
            path: "/refresh",
            cookies: { refresh_token: "x", csrf_token: "token-value" },
            headers: { "x-csrf-token": "token-value" },
          }),
        ),
      ),
    ).toBe(true);
  });

  it("rejects mismatched CSRF tokens", () => {
    expect(() =>
      guard.canActivate(
        contextFor(
          request({
            baseUrl: "/api/v1/organizations",
            path: "/",
            cookies: { refresh_token: "x", csrf_token: "alpha" },
            headers: { "x-csrf-token": "beta" },
          }),
        ),
      ),
    ).toThrow("Invalid CSRF token");
  });

  it("accepts matching CSRF cookie and header", () => {
    expect(
      guard.canActivate(
        contextFor(
          request({
            baseUrl: "/api/v1/organizations",
            path: "/",
            cookies: { refresh_token: "x", csrf_token: "token-value" },
            headers: { "x-csrf-token": "token-value" },
          }),
        ),
      ),
    ).toBe(true);
  });
});