import { SetMetadata } from "@nestjs/common";

export const RATE_LIMIT_KEY = "office-drama:rate-limit";

export interface RateLimitOptions {
  name: string;
  limit: number;
  windowSeconds: number;
}

export const RateLimit = (options: RateLimitOptions): MethodDecorator & ClassDecorator =>
  SetMetadata(RATE_LIMIT_KEY, options);
