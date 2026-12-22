import { Injectable } from "@nestjs/common";
import { MembershipStatus, PointTransactionType, Prisma, VotingRoundStatus } from "@prisma/client";
import { ConflictError, NotFoundError } from "../../common/errors/app-error";
import { LeaderboardCacheService } from "../leaderboard/leaderboard-cache.service";
import { AuditService } from "../audit-logs/audit.service";
import { OutboxService } from "../outbox/outbox.service";
import { PrismaService } from "../prisma/prisma.service";

export interface LeaderboardEntry {
  membershipId: string;
  name: string;
  points: number;
  awardWins: number;
}

export interface ResultView {
  id: string;
  roundId: string;
  awardId: string;
  winnerMembershipId: string;
  winnerName: string;
  voteCount: number;
  isTie: boolean;
  rank: number;
  finalizedAt: Date;
}

@Injectable()
export class ResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly leaderboardCache: LeaderboardCacheService,
  ) {}

  async leaderboard(
    organizationId: string,
    query: { page: number; pageSize: number },
  ): Promise<{ items: LeaderboardEntry[]; meta: Record<string, number> }> {
    const cached = await this.leaderboardCache.getCached(organizationId);
    if (cached) {
      return {
        items: (cached as { items: LeaderboardEntry[]; meta: Record<string, number> }).items,
        meta: (cached as { items: LeaderboardEntry[]; meta: Record<string, number> }).meta,
      };
    }
    const memberships = await this.prisma.organizationMembership.findMany({
      where: { organizationId, status: MembershipStatus.ACTIVE },
      select: { id: true, userId: true },
    });

    const transactions = await this.prisma.pointTransaction.findMany({
      where: { organizationId, type: PointTransactionType.AWARD_WIN },
      select: { membershipId: true, points: true, id: true },
    });

    const pointsByMembership = new Map<string, { points: number; wins: number }>();
    for (const transaction of transactions) {
      const entry = pointsByMembership.get(transaction.membershipId) ?? { points: 0, wins: 0 };
      entry.points += transaction.points;
      entry.wins += 1;
      pointsByMembership.set(transaction.membershipId, entry);
    }

    const userNames = await this.prisma.user.findMany({
      where: { id: { in: memberships.map((membership) => membership.userId) } },
      select: { id: true, name: true },
    });
    const nameByUser = new Map(userNames.map((user) => [user.id, user.name]));

    const items = memberships
      .map((membership) => {
        const totals = pointsByMembership.get(membership.id) ?? { points: 0, wins: 0 };
        return {
          membershipId: membership.id,
          name: nameByUser.get(membership.userId) ?? "Unknown",
          points: totals.points,
          awardWins: totals.wins,
        };
      })
      .sort((a, b) => b.points - a.points || b.awardWins - a.awardWins || a.name.localeCompare(b.name));

    const total = items.length;
    const skip = (query.page - 1) * query.pageSize;

    const result = {
      items: items.slice(skip, skip + query.pageSize),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    };

    await this.leaderboardCache.setCached(organizationId, result);
    return result;
  }

  async resultsForRound(organizationId: string, roundId: string): Promise<ResultView[]> {
    const rows = await this.prisma.votingResult.findMany({
      where: { organizationId, roundId },
      include: { winner: { include: { user: { select: { name: true } } } } },
      orderBy: { rank: "asc" },
    });

    return rows.map((row) => ({
      id: row.id,
      roundId: row.roundId,
      awardId: row.awardId,
      winnerMembershipId: row.winnerMembershipId,
      winnerName: row.winner.user.name,
      voteCount: row.voteCount,
      isTie: row.isTie,
      rank: row.rank,
      finalizedAt: row.finalizedAt,
    }));
  }

  async finalizeRound(
    organizationId: string,
    roundId: string,
    actor: { userId: string; membershipId: string },
  ): Promise<ResultView[]> {
    const round = await this.prisma.votingRound.findFirst({
      where: { id: roundId, organizationId },
      include: { award: true },
    });
    if (!round) {
      throw new NotFoundError("ROUND_NOT_FOUND", "Voting round not found");
    }
    if (round.status !== VotingRoundStatus.VOTING_CLOSED) {
      throw new ConflictError("ROUND_NOT_FINALIZABLE", "Only closed voting rounds can be finalized");
    }

    const counts = await this.prisma.vote.groupBy({
      by: ["nominationId"],
      where: { roundId },
      _count: { _all: true },
    });

    const voteTotals = new Map<string, number>();
    for (const count of counts) {
      voteTotals.set(count.nominationId, count._count._all);
    }

    const nominations = await this.prisma.nomination.findMany({
      where: { roundId, status: "APPROVED" },
      select: { id: true, nomineeMembershipId: true },
    });

    const ranked = nominations
      .map((nomination) => ({
        nominationId: nomination.id,
        nomineeMembershipId: nomination.nomineeMembershipId,
        voteCount: voteTotals.get(nomination.id) ?? 0,
      }))
      .filter((entry) => entry.voteCount > 0)
      .sort((a, b) => b.voteCount - a.voteCount);

    if (ranked.length === 0) {
      throw new ConflictError("NO_VOTES", "No votes were cast in this round");
    }

    const winnerVotes = ranked[0]!.voteCount;
    const tiedWinners = ranked.filter((entry) => entry.voteCount === winnerVotes);
    const isTie = tiedWinners.length > 1;

    const finalizedAt = new Date();

    const results = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.votingResult.count({ where: { roundId } });
      if (existing > 0) {
        throw new ConflictError("ROUND_ALREADY_FINALIZED", "This round was already finalized");
      }

      const createdResults: ResultView[] = [];

      for (const [index, entry] of ranked.entries()) {
        const rank = index + 1;
        const winner = tiedWinners.some((tied) => tied.nominationId === entry.nominationId);

        const result = await tx.votingResult.create({
          data: {
            organizationId,
            roundId,
            awardId: round.awardId,
            winnerMembershipId: entry.nomineeMembershipId,
            voteCount: entry.voteCount,
            isTie: isTie && winner,
            rank,
            snapshot: {
              awardName: round.award.name,
              roundTitle: round.title,
              totalVotes: counts.reduce((sum, count) => sum + count._count._all, 0),
              votesFor: entry.voteCount,
            },
            finalizedAt,
            finalizedById: actor.userId,
          },
          include: { winner: { include: { user: { select: { name: true } } } } },
        });

        createdResults.push({
          id: result.id,
          roundId: result.roundId,
          awardId: result.awardId,
          winnerMembershipId: result.winnerMembershipId,
          winnerName: result.winner.user.name,
          voteCount: result.voteCount,
          isTie: result.isTie,
          rank: result.rank,
          finalizedAt: result.finalizedAt,
        });

        if (rank === 1 && !isTie) {
          const awardPoints = round.award.points;
          const idempotencyKey = `award-win:${roundId}:${entry.nomineeMembershipId}`;

          const existingPoints = await tx.pointTransaction.findUnique({
            where: { idempotencyKey },
            select: { id: true },
          });

          if (!existingPoints && awardPoints > 0) {
            await tx.pointTransaction.create({
              data: {
                organizationId,
                membershipId: entry.nomineeMembershipId,
                roundId,
                awardId: round.awardId,
                type: PointTransactionType.AWARD_WIN,
                points: awardPoints,
                idempotencyKey,
                description: `Won ${round.award.name}`,
              },
            });
          }
        }
      }

      await tx.votingRound.update({
        where: { id: roundId },
        data: {
          status: VotingRoundStatus.FINALIZED,
          finalizedAt,
          finalizedById: actor.userId,
        },
      });

      await this.audit.record(
        {
          organizationId,
          actorUserId: actor.userId,
          actorMembershipId: actor.membershipId,
          action: "round.finalized",
          entityType: "voting_round",
          entityId: roundId,
          metadata: { isTie, winnerMembershipId: ranked[0]!.nomineeMembershipId },
        },
        tx,
      );

      await this.outbox.enqueue(
        {
          organizationId,
          aggregateType: "voting_round",
          aggregateId: roundId,
          eventType: "winner.announced",
          payload: {
            roundId,
            isTie,
            winners: ranked
              .filter((entry) => tiedWinners.some((tied) => tied.nominationId === entry.nominationId))
              .map((entry) => entry.nomineeMembershipId),
          },
        },
        tx,
      );

      return createdResults;
    });

    await this.leaderboardCache.invalidate(organizationId);
    return results;
  }
}

export type RoundWithAward = Prisma.VotingRoundGetPayload<{ include: { award: true } }>;
