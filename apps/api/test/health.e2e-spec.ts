import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/modules/prisma/prisma.service";

describe("Health and HTTP foundation (integration)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        isHealthy: jest.fn().mockResolvedValue(true),
        onModuleInit: jest.fn().mockResolvedValue(undefined),
        onModuleDestroy: jest.fn().mockResolvedValue(undefined),
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /api/v1/health returns an enveloped ok response", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/v1/health")
      .set("x-request-id", "test-request-id");

    expect(response.status).toBe(200);
    expect(response.headers["x-request-id"]).toBe("test-request-id");
    expect(response.body).toEqual({
      data: {
        status: "ok",
        service: "office-drama-api",
      },
      meta: {
        requestId: "test-request-id",
      },
    });
  });

  it("GET /api/v1/health/ready returns database readiness", async () => {
    const response = await request(app.getHttpServer()).get("/api/v1/health/ready");

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      status: "ok",
      checks: { database: true },
    });
  });

  it("returns a safe error envelope for unknown routes", async () => {
    const response = await request(app.getHttpServer()).get("/api/v1/missing-route");

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual(
      expect.objectContaining({
        code: "NOT_FOUND",
        message: "Cannot GET /api/v1/missing-route",
        requestId: expect.any(String),
      }),
    );
  });
});
