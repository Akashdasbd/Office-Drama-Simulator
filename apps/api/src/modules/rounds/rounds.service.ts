import { Injectable } from "@nestjs/common";
import { Prisma, VotingRoundStatus } from "@prisma/client";
import { ConflictError, NotFoundError, ValidationDomainError } from "../../common/errors/app-error";
import { AuditService } from "../audit-logs/audit.service";
import { OutboxService } from "../outbox/outbox.service";
import { PrismaService } from "../prisma/prisma.service";

export interface RoundView {
  id: string;
  organizationId: string;
  awardId: string;
  title: string;
  description: string | null;
  status: VotingRoundStatus;
  nominationsStartAt: Date | null;
  nominationsEndAt: Date | null;
  startsAt: Date;
  endsAt: Date;
  closedAt: Date | null;
  finalizedAt: Date | null;
  nominationCount: number;
  voteCount: number;
}

const ALLOWED_OPEN_TARGETS: Record<VotingRoundStatus, VotingRoundStatus[]> = {
  [VotingRoundStatus.DRAFT]: [VotingRoundStatus.NOMINATIONS_OPEN],
  [VotingRoundStatus.NOMINATIONS_OPEN]: [VotingRoundStatus.VOTING_OPEN, VotingRoundStatus.NOMINATIONS_CLOSED],
  [VotingRoundStatus.NOMINATIONS_CLOSED]: [VotingRoundStatus.VOTING_OPEN],
  [VotingRoundStatus.VOTING_OPEN]: [],
  [VotingRoundStatus.VOTING_CLOSED]: [],
  [VotingRoundStatus.FINALIZED]: [],
  [VotingRoundStatus.CANCELLED]: [],
};

const CLOSEABLE: VotingRoundStatus[] = [
  VotingRoundStatus.NOMINATIONS_OPEN,
  VotingRoundStatus.NOMINATIONS_CLOSED,
  VotingRoundStatus.VOTING_OPEN,
];

@Injectable()
export class RoundsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async list(
    organizationId: string,
    query: { page: number; pageSize: number; status?: VotingRoundStatus },
  ): Promise<{ items: RoundView[]; meta: Record<string, number> }> {
    const where: Prisma.VotingRoundWhereInput = {
      organizationId,
      ...(query.status ? { status: query.status } : {}),
    };

    const skip = (query.page - 1) * query.pageSize;
    const [rounds, total] = await this.prisma.$transaction([
      this.prisma.votingRound.findMany({
        where,
        include: {
          _count: { select: { nominations: true, votes: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: query.pageSize,
      }),
      this.prisma.votingRound.count({ where }),
    ]);

    return {
      items: rounds.map((round) => ({
        id: round.id,
        organizationId: round.organizationId,
        awardId: round.awardId,
        title: round.title,
        description: round.description,
        status: round.status,
        nominationsStartAt: round.nominationsStartAt,
        nominationsEndAt: round.nominationsEndAt,
        startsAt: round.startsAt,
        endsAt: round.endsAt,
        closedAt: round.closedAt,
        finalizedAt: round.finalizedAt,
        nominationCount: round._count.nominations,
        voteCount: round._count.votes,
      })),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    };
  }

  async get(organizationId: string, roundId: string): Promise<RoundView> {
    const round = await this.prisma.votingRound.findFirst({
      where: { id: roundId, organizationId },
      include: { _count: { select: { nominations: true, votes: true } } },
    });
    if (!round) {
      throw new NotFoundError("ROUND_NOT_FOUND", "Voting round not found");
    }
    return this.toView(round);
  }

  async create(
    organizationId: string,
    actorMembershipId: string,
    input: {
      awardId: string;
      title: string;
      description?: string;
      startsAt: Date;
      endsAt: Date;
      nominationsStartAt?: Date | null;
      nominationsEndAt?: Date | null;
    },
  ): Promise<RoundView> {
    const award = await this.prisma.award.findFirst({
      where: { id: input.awardId, organizationId },
      select: { id: true },
    });
    if (!award) {
      throw new ValidationDomainError("INVALID_AWARD", "Award does not belong to this organization");
    }

    if (input.endsAt <= input.startsAt) {
      throw new ValidationDomainError("INVALID_TIMING", "Round must end after it starts");
    }
    if (input.nominationsStartAt && input.nominationsEndAt && input.nominationsEndAt <= input.nominationsStartAt) {
      throw new ValidationDomainError("INVALID_TIMING", "Nominations must end after they start");
    }

    const round = await this.prisma.votingRound.create({
      data: {
        organizationId,
        awardId: input.awardId,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        status: VotingRoundStatus.DRAFT,
        nominationsStartAt: input.nominationsStartAt ?? null,
        nominationsEndAt: input.nominationsEndAt ?? null,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
      },
      include: { _count: { select: { nominations: true, votes: true } } },
    });

    await this.audit.record({
      organizationId,
      actorMembershipId,
      action: "round.created",
      entityType: "voting_round",
      entityId: round.id,
      metadata: { awardId: round.awardId, title: round.title },
    });

    return this.toView(round);
  }

  async update(
    organizationId: string,
    roundId: string,
    actorMembershipId: string,
    input: { title?: string; description?: string },
  ): Promise<RoundView> {
    const round = await this.prisma.votingRound.findFirst({
      where: { id: roundId, organizationId },
    });
    if (!round) {
      throw new NotFoundError("ROUND_NOT_FOUND", "Voting round not found");
    }
    if (round.status !== VotingRoundStatus.DRAFT) {
      throw new ConflictError("ROUND_NOT_EDITABLE", "Only draft rounds can be edited");
    }

    const updated = await this.prisma.votingRound.update({
      where: { id: round.id },
      data: {
        ...(input.title ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() || null } : {}),
      },
      include: { _count: { select: { nominations: true, votes: true } } },
    });

    await this.audit.record({
      organizationId,
      actorMembershipId,
      action: "round.updated",
      entityType: "voting_round",
      entityId: updated.id,
      metadata: { fields: Object.keys(input) },
    });

    return this.toView(updated);
  }

  async open(
    organizationId: string,
    roundId: string,
    actor: { userId: string; membershipId: string },
    targetStatus: "NOMINATIONS_OPEN" | "VOTING_OPEN",
  ): Promise<RoundView> {
    const round = await this.prisma.votingRound.findFirst({
      where: { id: roundId, organizationId },
    });
    if (!round) {
      throw new NotFoundError("ROUND_NOT_FOUND", "Voting round not found");
    }

    const allowed = ALLOWED_OPEN_TARGETS[round.status];
    if (!allowed.includes(targetStatus)) {
      throw new ConflictError(
        "INVALID_ROUND_TRANSITION",
        `Round cannot transition from ${round.status} to ${targetStatus}`,
      );
    }

    if (targetStatus === VotingRoundStatus.NOMINATIONS_OPEN) {
      const now = new Date();
      if (round.nominationsStartAt && now < round.nominationsStartAt) {
        throw new ConflictError("ROUND_NOT_STARTED", "Nominations have not started yet");
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.votingRound.update({
        where: { id: round.id },
        data: { status: targetStatus },
        include: { _count: { select: { nominations: true, votes: true } } },
      });

      await this.audit.record(
        {
          organizationId,
          actorUserId: actor.userId,
          actorMembershipId: actor.membershipId,
          action: `round.${targetStatus.toLowerCase()}`,
          entityType: "voting_round",
          entityId: round.id,
          metadata: { from: round.status, to: targetStatus },
        },
        tx,
      );

      await this.outbox.enqueue(
        {
          organizationId,
          aggregateType: "voting_round",
          aggregateId: round.id,
          eventType: "voting.closed",
          payload: { roundId: round.id, from: round.status, to: targetStatus },
        },
        tx,
      );

      return changed;
    });

    return this.toView(updated);
  }

  async close(
    organizationId: string,
    roundId: string,
    actor: { userId: string; membershipId: string },
  ): Promise<RoundView> {
    const round = await this.prisma.votingRound.findFirst({
      where: { id: roundId, organizationId },
    });
    if (!round) {
      throw new NotFoundError("ROUND_NOT_FOUND", "Voting round not found");
    }
    if (!CLOSEABLE.includes(round.status)) {
      throw new ConflictError("INVALID_ROUND_TRANSITION", "Round cannot be closed in its current state");
    }

    const targetStatus =
      round.status === VotingRoundStatus.VOTING_OPEN
        ? VotingRoundStatus.VOTING_CLOSED
        : VotingRoundStatus.NOMINATIONS_CLOSED;

    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.votingRound.update({
        where: { id: round.id },
        data: { status: targetStatus, closedAt: new Date() },
        include: { _count: { select: { nominations: true, votes: true } } },
      });

      await this.audit.record(
        {
          organizationId,
          actorUserId: actor.userId,
          actorMembershipId: actor.membershipId,
          action: "round.closed",
          entityType: "voting_round",
          entityId: round.id,
          metadata: { from: round.status, to: targetStatus },
        },
        tx,
      );

      await this.outbox.enqueue(
        {
          organizationId,
          aggregateType: "voting_round",
          aggregateId: round.id,
          eventType: "voting.closed",
          payload: { roundId: round.id, closedAt: changed.closedAt },
        },
        tx,
      );

      return changed;
    });

    return this.toView(updated);
  }

  private toView(round: RoundWithCounts): RoundView {
    return {
      id: round.id,
      organizationId: round.organizationId,
      awardId: round.awardId,
      title: round.title,
      description: round.description,
      status: round.status,
      nominationsStartAt: round.nominationsStartAt,
      nominationsEndAt: round.nominationsEndAt,
      startsAt: round.startsAt,
      endsAt: round.endsAt,
      closedAt: round.closedAt,
      finalizedAt: round.finalizedAt,
      nominationCount: round._count?.nominations ?? 0,
      voteCount: round._count?.votes ?? 0,
    };
  }
}

type RoundWithCounts = Prisma.VotingRoundGetPayload<{
  include: { _count: { select: { nominations: true; votes: true } } };
}>;
