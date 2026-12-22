import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import type { Response } from "express";
import { AppError } from "../errors/app-error";
import { getRequestId } from "../context/request-context";
import { AppLogger } from "../logging/logger.service";

interface ErrorBody {
  code: string;
  message: string;
  details?: unknown;
  requestId?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const requestId = getRequestId();
    const body = this.toErrorBody(exception, requestId);

    response.status(this.statusFor(exception)).json({ error: body });
  }

  private statusFor(exception: unknown): number {
    if (exception instanceof AppError) {
      return exception.statusCode;
    }
    if (exception instanceof HttpException) {
      return exception.getStatus();
    }
    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private toErrorBody(exception: unknown, requestId?: string): ErrorBody {
    if (exception instanceof AppError) {
      return {
        code: exception.code,
        message: exception.message,
        details: exception.details,
        requestId,
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();

      if (isRecord(response) && Array.isArray(response.message)) {
        return {
          code: status === HttpStatus.BAD_REQUEST ? "VALIDATION_ERROR" : this.codeForStatus(status),
          message: status === HttpStatus.BAD_REQUEST ? "Request validation failed" : exception.message,
          details: response.message,
          requestId,
        };
      }

      if (isRecord(response) && typeof response.message === "string") {
        return {
          code: status === HttpStatus.BAD_REQUEST ? "VALIDATION_ERROR" : this.codeForStatus(status),
          message: response.message,
          requestId,
        };
      }

      return {
        code: this.codeForStatus(status),
        message: exception.message,
        requestId,
      };
    }

    const error = exception instanceof Error ? exception : new Error(String(exception));
    this.logger.error({ message: error.message, stack: error.stack, details: isRecord(error) ? error : undefined });

    return {
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred",
      requestId,
    };
  }

  private codeForStatus(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return "VALIDATION_ERROR";
      case HttpStatus.UNAUTHORIZED:
        return "UNAUTHENTICATED";
      case HttpStatus.FORBIDDEN:
        return "FORBIDDEN";
      case HttpStatus.NOT_FOUND:
        return "NOT_FOUND";
      case HttpStatus.CONFLICT:
        return "CONFLICT";
      case HttpStatus.TOO_MANY_REQUESTS:
        return "RATE_LIMITED";
      default:
        return status >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR";
    }
  }
}
