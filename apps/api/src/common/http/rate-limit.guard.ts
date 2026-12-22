import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { AppError } from "../errors/app-error";
import { RedisService } from "../../modules/redis/redis.service";
import { RATE_LIMIT_KEY, type RateLimitOptions } from "./rate-limit.decorator";

interface MemoryBucket {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly memoryBuckets = new Map<string, MemoryBucket>();

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    // Health/liveness endpoints must never be rate-limited: orchestrators and
    // load balancers poll them frequently from stable IPs.
    if (this.isHealthRequest(request)) {
      return true;
    }

    // Rate limiting is disabled under the test environment so integration
    // suites can exercise auth flows without tripping per-IP limits.
    if (this.config.get<string>("NODE_ENV") === "test") {
      return true;
    }

    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const globalLimit = this.config.get<number>("GLOBAL_RATE_LIMIT_PER_MINUTE", 120);
    const limit = options?.limit ?? globalLimit;
    const windowSeconds = options?.windowSeconds ?? 60;
    const bucketName = options?.name ?? "global";
    const clientKey = request.ip ?? request.socket.remoteAddress ?? "unknown";
    const key = `rate:${bucketName}:${clientKey}`;

    const redisCount = await this.redis.incrementWindow(key, windowSeconds);
    const count = redisCount ?? this.incrementMemory(key, windowSeconds);

    if (count > limit) {
      throw new AppError("RATE_LIMITED", "Too many requests. Please try again later.", 429);
    }

    return true;
  }

  private isHealthRequest(request: Request): boolean {
    const path = `${request.baseUrl}${request.path}`;
    return /\/health$|\/health\/ready$/.test(path);
  }

  private incrementMemory(key: string, windowSeconds: number): number {
    const now = Date.now();
    const existing = this.memoryBuckets.get(key);

    if (!existing || existing.resetAt <= now) {
      this.memoryBuckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
      return 1;
    }

    existing.count += 1;

    if (this.memoryBuckets.size > 10_000) {
      for (const [bucketKey, bucket] of this.memoryBuckets) {
        if (bucket.resetAt <= now) {
          this.memoryBuckets.delete(bucketKey);
        }
      }
    }

    return existing.count;
  }
}
