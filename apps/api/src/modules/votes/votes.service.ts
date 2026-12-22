import { Injectable } from "@nestjs/common";
import { MembershipStatus, NominationStatus, VotingRoundStatus } from "@prisma/client";
import { ConflictError, ForbiddenError, NotFoundError } from "../../common/errors/app-error";
import { AuditService } from "../audit-logs/audit.service";
import { OutboxService } from "../outbox/outbox.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class VotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async cast(
    organizationId: string,
    roundId: string,
    actor: { userId: string; membershipId: string },
    nominationId: string,
  ): Promise<{ voteId: string; roundId: string; nominationId: string }> {
    const round = await this.prisma.votingRound.findFirst({
      where: { id: roundId, organizationId },
    });
    if (!round) {
      throw new NotFoundError("ROUND_NOT_FOUND", "Voting round not found");
    }
    if (round.status !== VotingRoundStatus.VOTING_OPEN) {
      throw new ConflictError("ROUND_NOT_OPEN", "Voting is not open for this round");
    }
    const now = new Date();
    if (now < round.startsAt || now > round.endsAt) {
      throw new ConflictError("ROUND_NOT_IN_WINDOW", "Voting is outside the round window");
    }

    const voter = await this.prisma.organizationMembership.findFirst({
      where: { id: actor.membershipId, organizationId, status: MembershipStatus.ACTIVE },
    });
    if (!voter) {
      throw new ForbiddenError("INACTIVE_VOTER", "You must be an active member to vote");
    }

    const nomination = await this.prisma.nomination.findFirst({
      where: { id: nominationId, organizationId, roundId },
    });
    if (!nomination) {
      throw new NotFoundError("NOMINATION_NOT_FOUND", "Nomination not found");
    }
    if (nomination.status !== NominationStatus.APPROVED) {
      throw new ConflictError("NOMINATION_NOT_APPROVED", "Only approved nominations can be voted for");
    }
    if (nomination.nomineeMembershipId === actor.membershipId) {
      throw new ConflictError("SELF_VOTE_NOT_ALLOWED", "You cannot vote for your own nomination");
    }

    const existing = await this.prisma.vote.findUnique({
      where: { roundId_voterMembershipId: { roundId, voterMembershipId: actor.membershipId } },
    });
    if (existing) {
      throw new ConflictError("ALREADY_VOTED", "You already voted in this round");
    }

    const vote = await this.prisma.$transaction(async (tx) => {
      const created = await tx.vote.create({
        data: {
          organizationId,
          roundId,
          nominationId,
          voterMembershipId: actor.membershipId,
        },
        select: { id: true, roundId: true, nominationId: true },
      });

      await this.audit.record(
        {
          organizationId,
          actorUserId: actor.userId,
          actorMembershipId: actor.membershipId,
          action: "vote.cast",
          entityType: "vote",
          entityId: created.id,
          metadata: { roundId, nominationId },
        },
        tx,
      );

      await this.outbox.enqueue(
        {
          organizationId,
          aggregateType: "vote",
          aggregateId: created.id,
          eventType: "vote.cast",
          payload: { voteId: created.id, roundId, nominationId },
        },
        tx,
      );

      return created;
    });

    return {
      voteId: vote.id,
      roundId: vote.roundId,
      nominationId: vote.nominationId,
    };
  }
}
