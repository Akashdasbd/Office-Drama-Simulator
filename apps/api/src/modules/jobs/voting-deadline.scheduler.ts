import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { VotingRoundStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class VotingDeadlineScheduler {
  private readonly logger = new Logger(VotingDeadlineScheduler.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron("*/5 * * * *", { name: "voting-deadlines" })
  async enforceDeadlines(): Promise<void> {
    const now = new Date();

    const expiredNominations = await this.prisma.votingRound.updateMany({
      where: {
        status: VotingRoundStatus.NOMINATIONS_OPEN,
        nominationsEndAt: { lte: now },
      },
      data: { status: VotingRoundStatus.NOMINATIONS_CLOSED },
    });

    const expiredVoting = await this.prisma.votingRound.updateMany({
      where: {
        status: VotingRoundStatus.VOTING_OPEN,
        endsAt: { lte: now },
      },
      data: { status: VotingRoundStatus.VOTING_CLOSED, closedAt: now },
    });

    if (expiredNominations.count > 0 || expiredVoting.count > 0) {
      this.logger.log(
        `Deadlines enforced: nominations=${expiredNominations.count}, voting=${expiredVoting.count}`,
      );
    }
  }
}