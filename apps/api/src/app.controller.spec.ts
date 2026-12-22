import { Test } from "@nestjs/testing";
import { HealthController } from "./modules/health/health.controller";
import { PrismaService } from "./modules/prisma/prisma.service";

describe("HealthController", () => {
  it("reports the API as healthy", async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: PrismaService,
          useValue: { isHealthy: jest.fn().mockResolvedValue(true) },
        },
      ],
    }).compile();

    const controller = moduleRef.get(HealthController);
    expect(controller.check()).toEqual({ status: "ok", service: "office-drama-api" });
    await expect(controller.readiness()).resolves.toEqual({
      status: "ok",
      checks: { database: true },
    });
  });
});
