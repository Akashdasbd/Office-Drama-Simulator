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

describeWithDatabase("Awards, rounds, nominations, votes, and results (integration)", () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let ownerToken: string;
  let employeeToken: string;
  let orgId: string;
  let awardId: string;
  let roundId: string;
  let employeeMembershipId: string;
  let otherEmployeeMembershipId: string;
  let approvedNominationId: string;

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

    const owner = await registerUser(app, "owner@example.test", "Owner");
    const employee = await registerUser(app, "employee@example.test", "Employee");
    await registerUser(app, "other@example.test", "Other");

    ownerToken = owner.token;
    employeeToken = employee.token;

    const org = await request(app.getHttpServer())
      .post("/api/v1/organizations")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Acme Tech", slug: "acme-tech" })
      .expect(201);
    orgId = org.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "employee@example.test", role: "EMPLOYEE" })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "other@example.test", role: "EMPLOYEE" })
      .expect(201);

    const employeeMembership = await prisma.organizationMembership.findFirst({
      where: { organizationId: orgId, user: { email: "employee@example.test" } },
    });
    const otherMembership = await prisma.organizationMembership.findFirst({
      where: { organizationId: orgId, user: { email: "other@example.test" } },
    });
    employeeMembershipId = employeeMembership!.id;
    otherEmployeeMembershipId = otherMembership!.id;

    const award = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/awards`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Meeting Survivor", description: "Survives meetings", points: 15 })
      .expect(201);
    awardId = award.body.data.id;

    const now = new Date();
    const round = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        awardId,
        title: "Meeting Survivor",
        startsAt: new Date(now.getTime() - 60_000).toISOString(),
        endsAt: new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
      })
      .expect(201);
    roundId = round.body.data.id;
  });

  afterAll(async () => {
    await cleanDatabase(prisma);
    await app.close();
    await prisma.$disconnect();
  });

  it("prevents employees from creating awards", async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/awards`)
      .set("Authorization", `Bearer ${employeeToken}`)
      .send({ name: "Secret Award", description: "Nope" })
      .expect(403);
  });

  it("rejects invalid round timing", async () => {
    const now = new Date();
    const response = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        awardId,
        title: "Bad timing",
        startsAt: now.toISOString(),
        endsAt: new Date(now.getTime() - 1000).toISOString(),
      })
      .expect(400);

    expect(response.body.error.code).toBe("INVALID_TIMING");
  });

  it("runs the full nomination -> moderation -> voting -> finalization flow", async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/open`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ targetStatus: "NOMINATIONS_OPEN" })
      .expect(201);

    const nomination = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/nominations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ nomineeMembershipId: employeeMembershipId, reason: "Survives every meeting" })
      .expect(201);
    approvedNominationId = nomination.body.data.id;
    expect(nomination.body.data.status).toBe("PENDING");

    const moderated = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/nominations/${approvedNominationId}/moderate`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ decision: "APPROVED", note: "Great candidate" })
      .expect(201);
    expect(moderated.body.data.status).toBe("APPROVED");

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/close`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/open`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ targetStatus: "VOTING_OPEN" })
      .expect(201);

    const vote = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/vote`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ nominationId: approvedNominationId })
      .expect(201);
    expect(vote.body.data.voteId).toEqual(expect.any(String));

    const selfVote = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/vote`)
      .set("Authorization", `Bearer ${employeeToken}`)
      .send({ nominationId: approvedNominationId })
      .expect(409);
    expect(selfVote.body.error.code).toBe("SELF_VOTE_NOT_ALLOWED");

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/close`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(201);

    const results = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/finalize`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(201);

    expect(results.body.data[0]).toEqual(
      expect.objectContaining({
        winnerMembershipId: employeeMembershipId,
        voteCount: 1,
        isTie: false,
        rank: 1,
      }),
    );

    const leaderboard = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${orgId}/leaderboard`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);

    expect(leaderboard.body.data.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          membershipId: employeeMembershipId,
          points: 15,
          awardWins: 1,
        }),
      ]),
    );

    const finalizeAgain = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/finalize`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(409);
    expect(finalizeAgain.body.error.code).toBe("ROUND_NOT_FINALIZABLE");
  });

  it("prevents voting in a round that is not open", async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/open`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ targetStatus: "NOMINATIONS_OPEN" })
      .expect(201);

    const response = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/vote`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ nominationId: "00000000-0000-4000-8000-000000000001" })
      .expect(409);

    expect(response.body.error.code).toBe("ROUND_NOT_OPEN");
  });

  it("creates a second nomination for a different member and blocks cross-tenant access", async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/open`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ targetStatus: "NOMINATIONS_OPEN" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/nominations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ nomineeMembershipId: otherEmployeeMembershipId, reason: "Also survives" })
      .expect(201);

    const duplicate = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/nominations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ nomineeMembershipId: otherEmployeeMembershipId, reason: "Duplicate" })
      .expect(409);
    expect(duplicate.body.error.code).toBe("ALREADY_NOMINATED");

    const outsider = await registerUser(app, "outsider@example.test", "Outsider");
    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${orgId}/rounds/${roundId}`)
      .set("Authorization", `Bearer ${outsider.token}`)
      .expect(403);
  });

  it("withdraws a pending nomination only by its nominator", async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/open`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ targetStatus: "NOMINATIONS_OPEN" })
      .expect(201);

    const nomination = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/nominations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ nomineeMembershipId: employeeMembershipId, reason: "Withdraw me" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/rounds/${roundId}/nominations/${nomination.body.data.id}/withdraw`)
      .set("Authorization", `Bearer ${employeeToken}`)
      .expect(403);
  });
});

async function registerUser(app: INestApplication, email: string, name: string) {
  const response = await request(app.getHttpServer())
    .post("/api/v1/auth/register")
    .send({ name, email, password: "Password123!" })
    .expect(201);

  return { token: response.body.data.accessToken as string, email };
}
