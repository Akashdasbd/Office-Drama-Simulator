import { Injectable, NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { createRequestId, getRequestContext, runWithRequestContext } from "../context/request-context";

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(request: Request, response: Response, next: NextFunction): void {
    const headerValue = request.headers["x-request-id"];
    const requestId = typeof headerValue === "string" && headerValue.length <= 128 && headerValue.length > 0
      ? headerValue
      : createRequestId();

    response.setHeader("x-request-id", requestId);

    runWithRequestContext({ requestId }, () => {
      next();
    });
  }
}

export function currentRequestId(): string | undefined {
  return getRequestContext()?.requestId;
}
