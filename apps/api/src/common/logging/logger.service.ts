import { Injectable, LoggerService as NestLoggerService } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import pino from "pino";
import { getRequestContext } from "../context/request-context";

type LogMetadata = Record<string, unknown>;

@Injectable()
export class AppLogger implements NestLoggerService {
  private readonly logger: pino.Logger;

  constructor(config: ConfigService) {
    const level = config.get<string>("LOG_LEVEL", config.get<string>("NODE_ENV") === "test" ? "silent" : "info");
    this.logger = pino({
      level,
      base: { service: "office-drama-api" },
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: {
        paths: [
          "password",
          "passwordHash",
          "token",
          "refreshToken",
          "accessToken",
          "authorization",
          "cookie",
          "secret",
          "req.headers.authorization",
          "req.headers.cookie",
        ],
        censor: "[REDACTED]",
      },
    });
  }

  private contextFields(metadata?: LogMetadata): LogMetadata {
    const context = getRequestContext();
    return {
      requestId: context?.requestId,
      userId: context?.userId,
      organizationId: context?.organizationId,
      ...metadata,
    };
  }

  log(message: unknown, context?: string): void {
    this.logger.info(this.contextFields({ context }), typeof message === "string" ? message : JSON.stringify(message));
  }

  error(message: unknown, trace?: string, context?: string): void {
    this.logger.error(
      this.contextFields({ context, trace }),
      typeof message === "string" ? message : JSON.stringify(message),
    );
  }

  warn(message: unknown, context?: string): void {
    this.logger.warn(this.contextFields({ context }), typeof message === "string" ? message : JSON.stringify(message));
  }

  debug(message: unknown, context?: string): void {
    this.logger.debug(this.contextFields({ context }), typeof message === "string" ? message : JSON.stringify(message));
  }

  verbose(message: unknown, context?: string): void {
    this.logger.trace(this.contextFields({ context }), typeof message === "string" ? message : JSON.stringify(message));
  }
}
