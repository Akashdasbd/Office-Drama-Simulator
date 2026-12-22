import type { INestApplication } from "@nestjs/common";
import { ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import type { PrismaClient } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { cleanDatabase, createTestPrismaClient } from "./support/database";

const describeWithDatabase =
  process.env.RUN_DATABASE_TESTS === "true" && Boolean(process.env.DATABASE_URL)
    ? describe
    : describe.skip;

describeWithDatabase("Auth and RBAC (integration)", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await prisma.$connect();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  afterAll(async () => {
    await cleanDatabase(prisma);
    await app.close();
    await prisma.$disconnect();
  });

  it("registers a user, sets cookies, and returns a safe profile", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ name: "Tanim Rahman", email: "Tanim@Example.test", password: "Password123!" })
      .expect(201);

    expect(response.body.data.user).toEqual(
      expect.objectContaining({
        email: "tanim@example.test",
        name: "Tanim Rahman",
      }),
    );
    expect(response.body.data.user.passwordHash).toBeUndefined();
    expect(response.body.data.accessToken).toEqual(expect.any(String));
    expect(response.headers["set-cookie"]).toEqual(
      expect.arrayContaining([expect.stringContaining("refresh_token=")]),
    );

    const stored = await prisma.user.findUnique({ where: { email: "tanim@example.test" } });
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("rejects duplicate registration", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ name: "Owner", email: "owner@example.test", password: "Password123!" })
      .expect(201);

    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ name: "Owner Again", email: "owner@example.test", password: "Password123!" })
      .expect(409);

    expect(response.body.error.code).toBe("EMAIL_ALREADY_EXISTS");
  });

  it("rejects invalid credentials without revealing account existence", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ name: "Owner", email: "owner@example.test", password: "Password123!" })
      .expect(201);

    const wrongPassword = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "owner@example.test", password: "WrongPassword1" })
      .expect(401);
    const unknownUser = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "missing@example.test", password: "Password123!" })
      .expect(401);

    expect(wrongPassword.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(unknownUser.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("rotates refresh tokens and revokes the family on reuse", async () => {
    const register = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ name: "Owner", email: "owner@example.test", password: "Password123!" })
      .expect(201);

    const firstCookies = cookieJar(register);
    const firstSession = await prisma.refreshSession.findMany({ where: { revokedAt: null } });
    expect(firstSession).toHaveLength(1);

    const rotated = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set("Cookie", firstCookies.cookieHeader)
      .set("x-csrf-token", firstCookies.csrfToken)
      .expect(201);

    const secondCookies = cookieJar(rotated);
    expect(secondCookies.refreshToken).not.toBe(firstCookies.refreshToken);

    const reuse = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set("Cookie", firstCookies.cookieHeader)
      .set("x-csrf-token", firstCookies.csrfToken)
      .expect(401);
    expect(reuse.body.error.code).toBe("REFRESH_TOKEN_REUSED");

    const activeSessions = await prisma.refreshSession.count({
      where: { userId: register.body.data.user.id, revokedAt: null },
    });
    expect(activeSessions).toBe(0);
  });

  it("returns the current user with memberships", async () => {
    const register = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ name: "Owner", email: "owner@example.test", password: "Password123!" })
      .expect(201);

    const accessToken = register.body.data.accessToken as string;

    const response = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);

    expect(response.body.data.user.email).toBe("owner@example.test");
    expect(response.body.data.memberships).toEqual([]);
  });

  it("creates an organization with the caller as owner", async () => {
    const register = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ name: "Owner", email: "owner@example.test", password: "Password123!" })
      .expect(201);

    const token = register.body.data.accessToken as string;

    const organization = await request(app.getHttpServer())
      .post("/api/v1/organizations")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Acme Tech", slug: "acme-tech" })
      .expect(201);

    expect(organization.body.data).toEqual(
      expect.objectContaining({ name: "Acme Tech", slug: "acme-tech", role: "OWNER" }),
    );

    const membership = await prisma.organizationMembership.findFirst({
      where: { organizationId: organization.body.data.id },
    });
    expect(membership?.role).toBe("OWNER");
    expect(membership?.status).toBe("ACTIVE");
  });

  it("prevents employees from managing members", async () => {
    const owner = await registerUser(app, "owner@example.test", "Owner");
    const employee = await registerUser(app, "employee@example.test", "Employee");

    const organization = await request(app.getHttpServer())
      .post("/api/v1/organizations")
      .set("Authorization", `Bearer ${owner.token}`)
      .send({ name: "Acme Tech", slug: "acme-tech" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${organization.body.data.id}/members`)
      .set("Authorization", `Bearer ${owner.token}`)
      .send({ email: "employee@example.test", role: "EMPLOYEE" })
      .expect(201);

    const forbidden = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${organization.body.data.id}/members`)
      .set("Authorization", `Bearer ${employee.token}`)
      .send({ email: "owner@example.test", role: "EMPLOYEE" })
      .expect(403);

    expect(forbidden.body.error.code).toBe("FORBIDDEN");
  });

  it("blocks cross-organization access", async () => {
    const outsider = await registerUser(app, "outsider@example.test", "Outsider");
    const owner = await registerUser(app, "owner@example.test", "Owner");

    const organization = await request(app.getHttpServer())
      .post("/api/v1/organizations")
      .set("Authorization", `Bearer ${owner.token}`)
      .send({ name: "Acme Tech", slug: "acme-tech" })
      .expect(201);

    const response = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${organization.body.data.id}`)
      .set("Authorization", `Bearer ${outsider.token}`)
      .expect(403);

    expect(response.body.error.code).toBe("ORGANIZATION_ACCESS_DENIED");
  });
});

async function registerUser(app: INestApplication, email: string, name: string) {
  const response = await request(app.getHttpServer())
    .post("/api/v1/auth/register")
    .send({ name, email, password: "Password123!" })
    .expect(201);

  return {
    token: response.body.data.accessToken as string,
    email,
  };
}

function cookieJar(response: request.Response): { cookieHeader: string; refreshToken: string; csrfToken: string } {
  const cookies = response.headers["set-cookie"];
  const list = Array.isArray(cookies) ? cookies : cookies ? [cookies] : [];
  const pairs = list
    .map((cookie) => cookie?.split(";")[0])
    .filter((pair): pair is string => Boolean(pair && pair.includes("=")));

  const refreshPair = pairs.find((pair) => pair.startsWith("refresh_token="));
  const csrfPair = pairs.find((pair) => pair.startsWith("csrf_token="));
  if (!refreshPair) {
    throw new Error("refresh_token cookie was not set");
  }

  return {
    cookieHeader: pairs.join("; "),
    refreshToken: refreshPair.slice("refresh_token=".length),
    csrfToken: csrfPair ? csrfPair.slice("csrf_token=".length) : "",
  };
}