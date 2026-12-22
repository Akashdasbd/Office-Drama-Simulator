import { Injectable } from "@nestjs/common";
import { NotificationsService } from "./notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";

@Injectable()
export class NotificationsWorkerService {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async handleNominationCreated(data: { nominationId: string; payload: unknown }): Promise<void> {
    const nominationId = data.nominationId;
    await this.notificationsEvent(nominationId, "NOMINATION_CREATED", "New nomination received");
  }

  async handleNominationApproved(data: { nominationId: string; payload: unknown }): Promise<void> {
    const nominationId = data.nominationId;
    await this.notificationsEvent(nominationId, "NOMINATION_APPROVED", "Nomination approved");
  }

  async handleWinnerAnnounced(data: {
    roundId: string;
    payload: { winners?: string[] };
  }): Promise<void> {
    const round = await this.prisma.votingRound.findUnique({
      where: { id: data.roundId },
      select: { title: true, organizationId: true },
    });
    if (!round) {
      return;
    }
    const winnerMembershipIds = data.payload.winners ?? [];
    for (const membershipId of winnerMembershipIds) {
      const membership = await this.prisma.organizationMembership.findUnique({
        where: { id: membershipId },
        select: { userId: true },
      });
      if (!membership) {
        continue;
      }
      const notification = await this.notifications.create({
        organizationId: round.organizationId,
        userId: membership.userId,
        type: "WINNER_ANNOUNCED",
        title: `You won ${round.title}!`,
        body: `Congratulations! You were announced as a winner of ${round.title}.`,
        data: { roundId: data.roundId },
      });
      this.realtime.emitToUser(membership.userId, "notification:new", {
        id: notification.id,
        type: "WINNER_ANNOUNCED",
        title: `You won ${round.title}!`,
      });
    }
  }

  private async notificationsEvent(nominationId: string, type: string, title: string): Promise<void> {
    const nomination = await this.prisma.nomination.findUnique({
      where: { id: nominationId },
      select: { organizationId: true, nominatorMembershipId: true, nominee: { select: { userId: true } } },
    });
    if (!nomination) {
      return;
    }
    const notification = await this.notifications.create({
      organizationId: nomination.organizationId,
      userId: nomination.nominee.userId,
      type,
      title,
      body: title,
      data: { nominationId },
    });
    this.realtime.emitToUser(nomination.nominee.userId, "notification:new", {
      id: notification.id,
      type,
      title,
    });
  }
}