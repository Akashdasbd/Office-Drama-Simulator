import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private available = false;
  private connecting: Promise<void> | null = null;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    if (this.config.get<string>("NODE_ENV") === "test") {
      return;
    }

    const redisUrl = this.config.get<string>("REDIS_URL");
    if (!redisUrl) {
      return;
    }

    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      connectTimeout: 750,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: (times) => (times > 3 ? null : 250),
    });
    this.client.on("error", () => {
      this.available = false;
    });
    this.client.on("ready", () => {
      this.available = true;
    });

    try {
      await this.client.connect();
      this.available = true;
    } catch {
      this.available = false;
      this.logger.warn("Redis is unavailable at startup; falling back to in-memory rate limiting.");
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      this.client.disconnect();
      this.client = null;
    }
    this.available = false;
  }

  isAvailable(): boolean {
    return this.available && this.client !== null;
  }

  async incrementWindow(key: string, windowSeconds: number): Promise<number | null> {
    if (!this.client || !this.available) {
      return null;
    }

    const current = this.connecting;
    if (current) {
      await current;
    }

    try {
      const result = await this.client
        .multi()
        .incr(key)
        .expire(key, windowSeconds)
        .exec();

      const count = result?.[0]?.[1];
      return typeof count === "number" ? count : null;
    } catch {
      this.available = false;
      this.logger.warn("Redis operation failed; falling back to in-memory rate limiting.");
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds?: number): Promise<boolean> {
    if (!this.client || !this.available) {
      return false;
    }
    try {
      const serialized = JSON.stringify(value);
      if (ttlSeconds && ttlSeconds > 0) {
        await this.client.set(key, serialized, "EX", ttlSeconds);
      } else {
        await this.client.set(key, serialized);
      }
      return true;
    } catch {
      this.available = false;
      this.logger.warn("Redis setJson failed; falling back to no cache.");
      return false;
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (!this.client || !this.available) {
      return null;
    }
    try {
      const raw = await this.client.get(key);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as T;
    } catch {
      this.available = false;
      this.logger.warn("Redis getJson failed; falling back to database.");
      return null;
    }
  }

  async del(key: string): Promise<void> {
    if (!this.client || !this.available) {
      return;
    }
    try {
      await this.client.del(key);
    } catch {
      this.available = false;
      this.logger.warn("Redis del failed; key may remain cached.");
    }
  }

  leaderboardKey(organizationId: string): string {
    return `leaderboard:${organizationId}`;
  }
}
