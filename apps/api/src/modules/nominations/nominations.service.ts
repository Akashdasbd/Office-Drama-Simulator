import { Injectable } from "@nestjs/common";
import { MembershipStatus, NominationStatus, Prisma, VotingRoundStatus } from "@prisma/client";
import { ConflictError, ForbiddenError, NotFoundError, ValidationDomainError } from "../../common/errors/app-error";
import { AuditService } from "../audit-logs/audit.service";
import { OutboxService } from "../outbox/outbox.service";
import { PrismaService } from "../prisma/prisma.service";

export interface NominationView {
  id: string;
  organizationId: string;
  roundId: string;
  nomineeMembershipId: string;
  nomineeName: string;
  nominatorMembershipId: string;
  nominatorName: string;
  reason: string;
  status: NominationStatus;
  moderatedById: string | null;
  moderatedAt: Date | null;
  moderationNote: string | null;
}

@Injectable()
export class NominationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async list(
    organizationId: string,
    roundId: string,
    query: { page: number; pageSize: number; status?: NominationStatus },
  ): Promise<{ items: NominationView[]; meta: Record<string, number> }> {
    const where: Prisma.NominationWhereInput = {
      organizationId,
      roundId,
      ...(query.status ? { status: query.status } : {}),
    };

    const skip = (query.page - 1) * query.pageSize;
    const [nominations, total] = await this.prisma.$transaction([
      this.prisma.nomination.findMany({
        where,
        include: {
          nominee: { include: { user: { select: { name: true } } } },
          nominator: { include: { user: { select: { name: true } } } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: query.pageSize,
      }),
      this.prisma.nomination.count({ where }),
    ]);

    return {
      items: nominations.map((nomination) => this.toView(nomination)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    };
  }

  async create(
    organizationId: string,
    roundId: string,
    actor: { userId: string; membershipId: string },
    input: { nomineeMembershipId: string; reason: string },
  ): Promise<NominationView> {
    const round = await this.prisma.votingRound.findFirst({
      where: { id: roundId, organizationId },
    });
    if (!round) {
      throw new NotFoundError("ROUND_NOT_FOUND", "Voting round not found");
    }
    if (round.status !== VotingRoundStatus.NOMINATIONS_OPEN) {
      throw new ConflictError("ROUND_NOT_ACCEPTING_NOMINATIONS", "This round is not accepting nominations");
    }

    const nominee = await this.prisma.organizationMembership.findFirst({
      where: { id: input.nomineeMembershipId, organizationId, status: MembershipStatus.ACTIVE },
      include: { user: { select: { name: true } } },
    });
    if (!nominee) {
      throw new ValidationDomainError("INVALID_NOMINEE", "Nominee must be an active member of this organization");
    }
    if (nominee.id === actor.membershipId) {
      throw new ValidationDomainError("SELF_NOMINATION_NOT_ALLOWED", "You cannot nominate yourself");
    }

    const existing = await this.prisma.nomination.findUnique({
      where: {
        roundId_nomineeMembershipId: { roundId, nomineeMembershipId: nominee.id },
      },
    });
    if (existing) {
      throw new ConflictError("ALREADY_NOMINATED", "This member was already nominated in this round");
    }

    const nomination = await this.prisma.$transaction(async (tx) => {
      const created = await tx.nomination.create({
        data: {
          organizationId,
          roundId,
          nomineeMembershipId: nominee.id,
          nominatorMembershipId: actor.membershipId,
          reason: input.reason.trim(),
          status: NominationStatus.PENDING,
        },
        include: {
          nominee: { include: { user: { select: { name: true } } } },
          nominator: { include: { user: { select: { name: true } } } },
        },
      });

      await this.audit.record(
        {
          organizationId,
          actorUserId: actor.userId,
          actorMembershipId: actor.membershipId,
          action: "nomination.created",
          entityType: "nomination",
          entityId: created.id,
          metadata: { roundId, nomineeMembershipId: nominee.id },
        },
        tx,
      );

      await this.outbox.enqueue(
        {
          organizationId,
          aggregateType: "nomination",
          aggregateId: created.id,
          eventType: "nomination.created",
          payload: { nominationId: created.id, roundId },
        },
        tx,
      );

      return created;
    });

    return this.toView(nomination);
  }

  async moderate(
    organizationId: string,
    roundId: string,
    nominationId: string,
    actor: { userId: string; membershipId: string },
    input: { decision: NominationStatus; note?: string },
  ): Promise<NominationView> {
    const nomination = await this.prisma.nomination.findFirst({
      where: { id: nominationId, organizationId, roundId },
    });
    if (!nomination) {
      throw new NotFoundError("NOMINATION_NOT_FOUND", "Nomination not found");
    }
    if (nomination.status !== NominationStatus.PENDING) {
      throw new ConflictError("NOMINATION_ALREADY_DECIDED", "This nomination was already moderated");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.nomination.update({
        where: { id: nomination.id },
        data: {
          status: input.decision,
          moderatedById: actor.membershipId,
          moderatedAt: new Date(),
          moderationNote: input.note?.trim() || null,
        },
        include: {
          nominee: { include: { user: { select: { name: true } } } },
          nominator: { include: { user: { select: { name: true } } } },
        },
      });

      await this.audit.record(
        {
          organizationId,
          actorUserId: actor.userId,
          actorMembershipId: actor.membershipId,
          action: "nomination.moderated",
          entityType: "nomination",
          entityId: nomination.id,
          metadata: { decision: input.decision },
        },
        tx,
      );

      if (input.decision === NominationStatus.APPROVED) {
        await this.outbox.enqueue(
          {
            organizationId,
            aggregateType: "nomination",
            aggregateId: nomination.id,
            eventType: "nomination.approved",
            payload: { nominationId: nomination.id, roundId },
          },
          tx,
        );
      }

      return changed;
    });

    return this.toView(updated);
  }

  async withdraw(
    organizationId: string,
    roundId: string,
    nominationId: string,
    actorMembershipId: string,
  ): Promise<void> {
    const nomination = await this.prisma.nomination.findFirst({
      where: { id: nominationId, organizationId, roundId },
    });
    if (!nomination) {
      throw new NotFoundError("NOMINATION_NOT_FOUND", "Nomination not found");
    }
    if (nomination.nominatorMembershipId !== actorMembershipId) {
      throw new ForbiddenError("NOT_NOMINATOR", "Only the nominator can withdraw this nomination");
    }
    if (nomination.status !== NominationStatus.PENDING) {
      throw new ConflictError("NOMINATION_NOT_WITHDRAWABLE", "This nomination can no longer be withdrawn");
    }

    await this.prisma.nomination.update({
      where: { id: nomination.id },
      data: { status: NominationStatus.WITHDRAWN },
    });
  }

  private toView(nomination: NominationWithMembers): NominationView {
    return {
      id: nomination.id,
      organizationId: nomination.organizationId,
      roundId: nomination.roundId,
      nomineeMembershipId: nomination.nomineeMembershipId,
      nomineeName: nomination.nominee.user.name,
      nominatorMembershipId: nomination.nominatorMembershipId,
      nominatorName: nomination.nominator.user.name,
      reason: nomination.reason,
      status: nomination.status,
      moderatedById: nomination.moderatedById,
      moderatedAt: nomination.moderatedAt,
      moderationNote: nomination.moderationNote,
    };
  }
}

type NominationWithMembers = Prisma.NominationGetPayload<{
  include: {
    nominee: { include: { user: { select: { name: true } } } };
    nominator: { include: { user: { select: { name: true } } } };
  };
}>;
