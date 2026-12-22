import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { OutboxEventStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class CleanupScheduler {
  private readonly logger = new Logger(CleanupScheduler.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron("0 3 * * *", { name: "cleanup" })
  async cleanup(): Promise<void> {
    const cutoff = new Date(Date.now() - 30 * 86_400_000);

    const revokedSessions = await this.prisma.refreshSession.deleteMany({
      where: { revokedAt: { lte: cutoff } },
    });

    const deadLetterEvents = await this.prisma.outboxEvent.deleteMany({
      where: { status: OutboxEventStatus.DEAD_LETTER, updatedAt: { lte: cutoff } },
    });

    if (revokedSessions.count > 0 || deadLetterEvents.count > 0) {
      this.logger.log(
        `Cleanup removed revokedSessions=${revokedSessions.count}, deadLetterOutbox=${deadLetterEvents.count}`,
      );
    }
  }
}