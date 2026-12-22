import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import type { Response } from "express";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";
import { getRequestId } from "../context/request-context";

interface MetaPayload {
  meta: Record<string, unknown>;
}

function hasMetaPayload(value: unknown): value is MetaPayload {
  return typeof value === "object" && value !== null && "meta" in value;
}

@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const response = context.switchToHttp().getResponse<Response>();

    return next.handle().pipe(
      map((payload: unknown) => {
        if (response.statusCode === 204 || payload === undefined) {
          return payload;
        }

        const requestId = getRequestId();

        if (hasMetaPayload(payload)) {
          const { meta, ...rest } = payload;
          return {
            data: rest,
            meta: { requestId, ...meta },
          };
        }

        return {
          data: payload,
          meta: { requestId },
        };
      }),
    );
  }
}
