import { NotificationsService } from "./notifications.service";
import type { PrismaService } from "../prisma/prisma.service";

describe("NotificationsService", () => {
  it("creates a notification for a user", async () => {
    const create = jest.fn().mockResolvedValue({ id: "notification-1" });
    const prisma = { notification: { create } } as unknown as PrismaService;
    const service = new NotificationsService(prisma);

    const result = await service.create({
      userId: "user-1",
      type: "WINNER_ANNOUNCED",
      title: "You won!",
      body: "Congratulations!",
    });

    expect(result.id).toBe("notification-1");
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "user-1",
          type: "WINNER_ANNOUNCED",
          title: "You won!",
          body: "Congratulations!",
        }),
      }),
    );
  });

  it("returns unread and total counts", async () => {
    const count = jest.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(10);
    const prisma = {
      notification: { count },
      $transaction: jest.fn().mockImplementation(async (calls: Promise<number>[]) => Promise.all(calls)),
    } as unknown as PrismaService;
    const service = new NotificationsService(prisma);

    const counts = await service.counts("user-1");
    expect(counts).toEqual({ unread: 3, total: 10 });
  });

  it("marks all notifications read for the user", async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 4 });
    const prisma = { notification: { updateMany } } as unknown as PrismaService;
    const service = new NotificationsService(prisma);

    await service.markAllRead("user-1");
    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: "user-1", readAt: null },
      data: { readAt: expect.any(Date) },
    });
  });
});