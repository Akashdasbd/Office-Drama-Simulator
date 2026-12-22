import type { CallHandler, ExecutionContext } from "@nestjs/common";
import { of, lastValueFrom } from "rxjs";
import { ResponseEnvelopeInterceptor } from "./response-envelope.interceptor";
import { runWithRequestContext } from "../context/request-context";

function executionContext(statusCode = 200): ExecutionContext {
  return {
    switchToHttp: () => ({ getResponse: () => ({ statusCode }) }),
  } as unknown as ExecutionContext;
}

function handler(payload: unknown): CallHandler {
  return { handle: () => of(payload) };
}

describe("ResponseEnvelopeInterceptor", () => {
  const interceptor = new ResponseEnvelopeInterceptor();

  it("wraps payloads in the data/meta envelope", async () => {
    const result = await runWithRequestContext({ requestId: "req-1" }, () =>
      lastValueFrom(interceptor.intercept(executionContext(), handler({ ok: true }))),
    );

    expect(result).toEqual({ data: { ok: true }, meta: { requestId: "req-1" } });
  });

  it("merges pagination metadata", async () => {
    const result = await runWithRequestContext({ requestId: "req-2" }, () =>
      lastValueFrom(
        interceptor.intercept(executionContext(), handler({ items: [], meta: { page: 1 } })),
      ),
    );

    expect(result).toEqual({
      data: { items: [] },
      meta: { requestId: "req-2", page: 1 },
    });
  });

  it("leaves 204 responses untouched", async () => {
    const result = await lastValueFrom(interceptor.intercept(executionContext(204), handler(undefined)));
    expect(result).toBeUndefined();
  });
});
