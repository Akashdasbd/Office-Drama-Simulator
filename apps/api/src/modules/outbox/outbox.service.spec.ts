import { OutboxService } from "./outbox.service";
import type { PrismaService } from "../prisma/prisma.service";

describe("OutboxService", () => {
  it("persists an outbox event with the provided transaction client", async () => {
    const create = jest.fn().mockResolvedValue({});
    const tx = { outboxEvent: { create } } as unknown as Parameters<OutboxService["enqueue"]>[1];
    const prisma = { outboxEvent: { create: jest.fn() } } as unknown as PrismaService;
    const service = new OutboxService(prisma);
    const availableAt = new Date("2026-12-21T00:00:00.000Z");

    await service.enqueue(
      {
        organizationId: "22222222-2222-4222-8222-222222222201",
        aggregateType: "nomination",
        aggregateId: "66666666-6666-4666-8666-666666666601",
        eventType: "nomination.created",
        payload: { nominationId: "66666666-6666-4666-8666-666666666601" },
        availableAt,
      },
      tx,
    );

    expect(create).toHaveBeenCalledWith({
      data: {
        organizationId: "22222222-2222-4222-8222-222222222201",
        aggregateType: "nomination",
        aggregateId: "66666666-6666-4666-8666-666666666601",
        eventType: "nomination.created",
        payload: { nominationId: "66666666-6666-4666-8666-666666666601" },
        availableAt,
      },
    });
    expect(prisma.outboxEvent.create).not.toHaveBeenCalled();
  });

  it("uses the Prisma client when no transaction is supplied", async () => {
    const create = jest.fn().mockResolvedValue({});
    const prisma = { outboxEvent: { create } } as unknown as PrismaService;
    const service = new OutboxService(prisma);

    await service.enqueue({
      aggregateType: "organization",
      aggregateId: "22222222-2222-4222-8222-222222222201",
      eventType: "leaderboard.updated",
      payload: { rank: 1 },
    });

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        aggregateType: "organization",
        aggregateId: "22222222-2222-4222-8222-222222222201",
        eventType: "leaderboard.updated",
      }),
    });
  });
});
