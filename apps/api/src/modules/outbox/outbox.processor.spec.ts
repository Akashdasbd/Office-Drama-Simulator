import { OutboxEventStatus } from "@prisma/client";
import type { ConfigService } from "@nestjs/config";
import type { OutboxEvent } from "@prisma/client";
import { OutboxProcessor } from "./outbox.processor";
import type { PrismaService } from "../prisma/prisma.service";
import type { QueuesService } from "../queues/queues.service";

function event(overrides: Partial<OutboxEvent> = {}): OutboxEvent {
  return {
    id: "event-1",
    organizationId: "org-1",
    aggregateType: "nomination",
    aggregateId: "nom-1",
    eventType: "nomination.created",
    payload: {},
    status: OutboxEventStatus.PENDING,
    attempts: 0,
    availableAt: new Date(),
    lockedAt: null,
    lockedBy: null,
    lastError: null,
    processedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as OutboxEvent;
}

function createProcessor() {
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const update = jest.fn().mockResolvedValue({});
  const findMany = jest.fn().mockResolvedValue([]);
  const prisma = {
    outboxEvent: { findMany, updateMany, update },
  } as unknown as PrismaService;
  const config = {
    get: (key: string, fallback?: unknown) => fallback,
  } as unknown as ConfigService;
  const queues = { add: jest.fn().mockResolvedValue(true) } as unknown as QueuesService;
  const processor = new OutboxProcessor(prisma, config, queues);
  return { processor, prisma, queues, updateMany, update, findMany };
}

describe("OutboxProcessor", () => {
  it("claims and dispatches nomination.created events", async () => {
    const { processor, prisma, queues, findMany } = createProcessor();
    findMany.mockResolvedValue([event()]);

    await processor.tick();

    expect(prisma.outboxEvent.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: "event-1" }) }),
    );
    expect(queues.add).toHaveBeenCalledWith(
      "notifications",
      "nomination.received",
      expect.objectContaining({ nominationId: "nom-1" }),
    );
    expect(prisma.outboxEvent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: OutboxEventStatus.PROCESSED }),
      }),
    );
  });

  it("marks events as failed and retries with backoff", async () => {
    const { processor, prisma, queues, findMany } = createProcessor();
    findMany.mockResolvedValue([event()]);
    (queues.add as jest.Mock).mockRejectedValue(new Error("redis down"));

    await processor.tick();

    expect(prisma.outboxEvent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: OutboxEventStatus.FAILED, attempts: 1 }),
      }),
    );
  });

  it("dead-letters events after max attempts", async () => {
    const { processor, prisma, queues, findMany } = createProcessor();
    findMany.mockResolvedValue([event({ attempts: 4 })]);
    (queues.add as jest.Mock).mockRejectedValue(new Error("queue unavailable"));

    await processor.tick();

    const updateCall = prisma.outboxEvent.update as jest.Mock;
    expect(updateCall).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: OutboxEventStatus.DEAD_LETTER, attempts: 5 }),
      }),
    );
  });

  it("does not claim events already locked by this instance", async () => {
    const { processor, prisma, findMany } = createProcessor();
    findMany.mockResolvedValue([event()]);
    (prisma.outboxEvent.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

    await processor.tick();

    expect(prisma.outboxEvent.update).not.toHaveBeenCalled();
  });
});