import { Injectable, Logger } from "@nestjs/common";
import { OutboxEventStatus, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { ConfigService } from "@nestjs/config";
import { QueuesService } from "../queues/queues.service";
import { PrismaService } from "../prisma/prisma.service";

const CLAIM_LOCK_TIMEOUT_MS = 30_000;

@Injectable()
export class OutboxProcessor {
  private readonly logger = new Logger(OutboxProcessor.name);
  private readonly instanceId = `outbox-${randomUUID()}`;
  private processing = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly queues: QueuesService,
  ) {}

  async tick(): Promise<number> {
    if (this.processing || this.config.get<string>("NODE_ENV") === "test") {
      return 0;
    }

    this.processing = true;
    try {
      const batchSize = this.config.get<number>("OUTBOX_POLL_BATCH_SIZE", 20);
      const events = await this.prisma.outboxEvent.findMany({
        where: {
          status: { in: [OutboxEventStatus.PENDING, OutboxEventStatus.FAILED] },
          availableAt: { lte: new Date() },
          OR: [{ lockedAt: null }, { lockedAt: { lt: new Date(Date.now() - CLAIM_LOCK_TIMEOUT_MS) } }],
        },
        orderBy: { availableAt: "asc" },
        take: batchSize,
      });

      let processed = 0;
      for (const event of events) {
        const claimed = await this.claim(event.id);
        if (!claimed) {
          continue;
        }
        await this.process(event);
        processed += 1;
      }
      return processed;
    } finally {
      this.processing = false;
    }
  }

  private async claim(id: string): Promise<boolean> {
    const result = await this.prisma.outboxEvent.updateMany({
      where: {
        id,
        status: { in: [OutboxEventStatus.PENDING, OutboxEventStatus.FAILED] },
        OR: [{ lockedAt: null }, { lockedAt: { lt: new Date(Date.now() - CLAIM_LOCK_TIMEOUT_MS) } }],
      },
      data: {
        status: OutboxEventStatus.PROCESSING,
        lockedAt: new Date(),
        lockedBy: this.instanceId,
      },
    });
    return result.count === 1;
  }

  private async process(event: Prisma.OutboxEventGetPayload<Record<string, never>>): Promise<void> {
    try {
      switch (event.eventType) {
        case "nomination.created":
          await this.queues.add("notifications", "nomination.received", {
            organizationId: event.organizationId,
            nominationId: event.aggregateId,
            payload: event.payload,
          });
          break;
        case "nomination.approved":
          await this.queues.add("notifications", "nomination.approved", {
            organizationId: event.organizationId,
            nominationId: event.aggregateId,
            payload: event.payload,
          });
          break;
        case "vote.cast":
          break;
        case "voting.closed":
          await this.queues.add("leaderboard", "recalculate", {
            organizationId: event.organizationId,
            roundId: event.aggregateId,
          });
          break;
        case "winner.announced":
          await this.queues.add("notifications", "winner.announced", {
            organizationId: event.organizationId,
            roundId: event.aggregateId,
            payload: event.payload,
          });
          await this.queues.add("leaderboard", "recalculate", {
            organizationId: event.organizationId,
            roundId: event.aggregateId,
          });
          await this.queues.add("email", "winner.announced", {
            organizationId: event.organizationId,
            payload: event.payload,
          });
          break;
        default:
          this.logger.warn(`Unhandled outbox event type: ${event.eventType}`);
      }

      await this.prisma.outboxEvent.update({
        where: { id: event.id },
        data: { status: OutboxEventStatus.PROCESSED, processedAt: new Date(), lockedAt: null, lockedBy: null },
      });
    } catch (error: unknown) {
      this.logger.warn(`Outbox event ${event.id} processing failed: ${error instanceof Error ? error.message : String(error)}`);
      await this.markFailed(event);
    }
  }

  private async markFailed(event: Prisma.OutboxEventGetPayload<Record<string, never>>): Promise<void> {
    const maxAttempts = this.config.get<number>("OUTBOX_MAX_ATTEMPTS", 5);
    const attempts = event.attempts + 1;
    const deadLetter = attempts >= maxAttempts;

    await this.prisma.outboxEvent.update({
      where: { id: event.id },
      data: {
        status: deadLetter ? OutboxEventStatus.DEAD_LETTER : OutboxEventStatus.FAILED,
        attempts,
        lastError: "processing failed",
        availableAt: deadLetter ? new Date() : new Date(Date.now() + attempts * 2_000),
        lockedAt: null,
        lockedBy: null,
      },
    });
  }
}