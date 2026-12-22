import { Injectable } from "@nestjs/common";
import { RedisService } from "../redis/redis.service";
import { PrismaService } from "../prisma/prisma.service";

const LEADERBOARD_TTL_SECONDS = 60;

@Injectable()
export class LeaderboardCacheService {
  constructor(
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
  ) {}

  async getCached(organizationId: string): Promise<unknown | null> {
    return this.redis.getJson(this.redis.leaderboardKey(organizationId));
  }

  async setCached(organizationId: string, value: unknown): Promise<void> {
    await this.redis.setJson(this.redis.leaderboardKey(organizationId), value, LEADERBOARD_TTL_SECONDS);
  }

  async invalidate(organizationId: string): Promise<void> {
    await this.redis.del(this.redis.leaderboardKey(organizationId));
  }
}