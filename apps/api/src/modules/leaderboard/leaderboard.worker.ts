import { Injectable, Logger } from "@nestjs/common";
import { LeaderboardCacheService } from "../leaderboard/leaderboard-cache.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class LeaderboardWorkerService {
  private readonly logger = new Logger(LeaderboardWorkerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly leaderboardCache: LeaderboardCacheService,
  ) {}

  async recalculate(data: { organizationId?: string | null; roundId: string }): Promise<void> {
    if (!data.organizationId) {
      const round = await this.prisma.votingRound.findUnique({
        where: { id: data.roundId },
        select: { organizationId: true },
      });
      data.organizationId = round?.organizationId ?? null;
    }

    if (!data.organizationId) {
      return;
    }

    await this.leaderboardCache.invalidate(data.organizationId);
    this.logger.debug(`Leaderboard invalidated for organization ${data.organizationId}`);
  }
}