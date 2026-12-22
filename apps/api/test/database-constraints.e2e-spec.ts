import type { PrismaClient } from "@prisma/client";
import { cleanDatabase, createTestPrismaClient } from "./support/database";

const describeWithDatabase =
  process.env.RUN_DATABASE_TESTS === "true" && Boolean(process.env.DATABASE_URL)
    ? describe
    : describe.skip;

const ids = {
  userOwner: "11111111-1111-4111-8111-111111111101",
  userManager: "11111111-1111-4111-8111-111111111102",
  userEmployee: "11111111-1111-4111-8111-111111111103",
  userVoter: "11111111-1111-4111-8111-111111111104",
  org: "22222222-2222-4222-8222-222222222201",
  otherOrg: "22222222-2222-4222-8222-222222222202",
  department: "33333333-3333-4333-8333-333333333301",
  award: "44444444-4444-4444-8444-444444444401",
  round: "55555555-5555-4555-8555-555555555501",
  nomination: "66666666-6666-4666-8666-666666666601",
};

async function membershipId(prisma: PrismaClient, userId: string) {
  return prisma.organizationMembership.findUniqueOrThrow({
    where: { organizationId_userId: { organizationId: ids.org, userId } },
  });
}

async function seedBaseGraph(prisma: PrismaClient): Promise<void> {
  await prisma.user.createMany({
    data: [
      { id: ids.userOwner, email: "owner@example.test", name: "Owner", passwordHash: "hash" },
      { id: ids.userManager, email: "manager@example.test", name: "Manager", passwordHash: "hash" },
      { id: ids.userEmployee, email: "employee@example.test", name: "Employee", passwordHash: "hash" },
      { id: ids.userVoter, email: "voter@example.test", name: "Voter", passwordHash: "hash" },
    ],
  });

  await prisma.organization.createMany({
    data: [
      { id: ids.org, name: "Acme Test", slug: "acme-test" },
      { id: ids.otherOrg, name: "Other Test", slug: "other-test" },
    ],
  });

  await prisma.department.create({
    data: { id: ids.department, organizationId: ids.org, name: "Engineering" },
  });

  const owner = await prisma.organizationMembership.create({
    data: { organizationId: ids.org, userId: ids.userOwner, role: "OWNER", status: "ACTIVE" },
  });
  const manager = await prisma.organizationMembership.create({
    data: { organizationId: ids.org, userId: ids.userManager, role: "MANAGER", status: "ACTIVE" },
  });
  const employee = await prisma.organizationMembership.create({
    data: {
      organizationId: ids.org,
      userId: ids.userEmployee,
      role: "EMPLOYEE",
      status: "ACTIVE",
      departmentId: ids.department,
    },
  });
  await prisma.organizationMembership.create({
    data: { organizationId: ids.org, userId: ids.userVoter, role: "EMPLOYEE", status: "ACTIVE" },
  });

  await prisma.award.create({
    data: {
      id: ids.award,
      organizationId: ids.org,
      name: "Meeting Survivor",
      description: "Survives meetings",
      points: 15,
    },
  });

  await prisma.votingRound.create({
    data: {
      id: ids.round,
      organizationId: ids.org,
      awardId: ids.award,
      title: "Meeting Survivor",
      status: "VOTING_OPEN",
      startsAt: new Date(Date.now() - 60_000),
      endsAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });

  await prisma.nomination.create({
    data: {
      id: ids.nomination,
      organizationId: ids.org,
      roundId: ids.round,
      nomineeMembershipId: employee.id,
      nominatorMembershipId: owner.id,
      reason: "Always survives the meetings.",
      status: "APPROVED",
      moderatedById: manager.id,
      moderatedAt: new Date(),
    },
  });
}

describeWithDatabase("Database integrity constraints (integration)", () => {
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    await prisma.$connect();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
    await seedBaseGraph(prisma);
  });

  afterAll(async () => {
    await cleanDatabase(prisma);
    await prisma.$disconnect();
  });

  it("enforces unique user emails", async () => {
    await expect(
      prisma.user.create({
        data: {
          id: "11111111-1111-4111-8111-111111111199",
          email: "owner@example.test",
          name: "Duplicate",
          passwordHash: "hash",
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("rejects negative award points at the database layer", async () => {
    await expect(
      prisma.award.create({
        data: {
          organizationId: ids.org,
          name: "Negative Points",
          description: "Should fail",
          points: -1,
        },
      }),
    ).rejects.toThrow();
  });

  it("rejects voting rounds whose end time is not after start time", async () => {
    const now = new Date();
    await expect(
      prisma.votingRound.create({
        data: {
          organizationId: ids.org,
          awardId: ids.award,
          title: "Invalid window",
          startsAt: now,
          endsAt: now,
        },
      }),
    ).rejects.toThrow();
  });

  it("rejects self-nomination at the database layer", async () => {
    const membership = await membershipId(prisma, ids.userEmployee);

    await expect(
      prisma.nomination.create({
        data: {
          organizationId: ids.org,
          roundId: ids.round,
          nomineeMembershipId: membership.id,
          nominatorMembershipId: membership.id,
          reason: "Self nomination should fail.",
        },
      }),
    ).rejects.toThrow();
  });

  it("rejects votes for unapproved nominations", async () => {
    const voter = await membershipId(prisma, ids.userVoter);
    const manager = await membershipId(prisma, ids.userManager);
    const employee = await membershipId(prisma, ids.userEmployee);
    const pending = await prisma.nomination.create({
      data: {
        id: "66666666-6666-4666-8666-666666666602",
        organizationId: ids.org,
        roundId: ids.round,
        nomineeMembershipId: manager.id,
        nominatorMembershipId: employee.id,
        reason: "Pending nomination",
      },
    });

    await expect(
      prisma.vote.create({
        data: {
          organizationId: ids.org,
          roundId: ids.round,
          nominationId: pending.id,
          voterMembershipId: voter.id,
        },
      }),
    ).rejects.toThrow();
  });

  it("rejects self-votes at the database layer", async () => {
    const nominee = await membershipId(prisma, ids.userEmployee);

    await expect(
      prisma.vote.create({
        data: {
          organizationId: ids.org,
          roundId: ids.round,
          nominationId: ids.nomination,
          voterMembershipId: nominee.id,
        },
      }),
    ).rejects.toThrow();
  });

  it("rejects duplicate votes for the same voter and round", async () => {
    const voter = await membershipId(prisma, ids.userVoter);
    const data = {
      organizationId: ids.org,
      roundId: ids.round,
      nominationId: ids.nomination,
      voterMembershipId: voter.id,
    };

    await prisma.vote.create({ data });
    await expect(prisma.vote.create({ data })).rejects.toMatchObject({ code: "P2002" });
  });

  it("rejects votes when voting is outside the active window", async () => {
    const voter = await membershipId(prisma, ids.userVoter);
    await prisma.votingRound.update({
      where: { id: ids.round },
      data: { endsAt: new Date(Date.now() - 60_000) },
    });

    await expect(
      prisma.vote.create({
        data: {
          organizationId: ids.org,
          roundId: ids.round,
          nominationId: ids.nomination,
          voterMembershipId: voter.id,
        },
      }),
    ).rejects.toThrow();
  });

  it("rejects cross-organization nomination references", async () => {
    const foreignMembership = await prisma.organizationMembership.create({
      data: { organizationId: ids.otherOrg, userId: ids.userVoter, role: "EMPLOYEE", status: "ACTIVE" },
    });
    const nominator = await membershipId(prisma, ids.userEmployee);

    await expect(
      prisma.nomination.create({
        data: {
          organizationId: ids.org,
          roundId: ids.round,
          nomineeMembershipId: foreignMembership.id,
          nominatorMembershipId: nominator.id,
          reason: "Cross-tenant reference",
        },
      }),
    ).rejects.toThrow();
  });

  it("enforces point transaction idempotency", async () => {
    const winner = await membershipId(prisma, ids.userEmployee);
    const data = {
      organizationId: ids.org,
      membershipId: winner.id,
      roundId: ids.round,
      awardId: ids.award,
      points: 15,
      idempotencyKey: `award-win:${ids.round}:${winner.id}`,
      description: "Meeting Survivor winner",
    };

    await prisma.pointTransaction.create({ data });
    await expect(prisma.pointTransaction.create({ data })).rejects.toMatchObject({ code: "P2002" });
  });

  it("rejects negative award-win point transactions", async () => {
    const winner = await membershipId(prisma, ids.userEmployee);

    await expect(
      prisma.pointTransaction.create({
        data: {
          organizationId: ids.org,
          membershipId: winner.id,
          roundId: ids.round,
          awardId: ids.award,
          points: -5,
          idempotencyKey: "negative-award-win",
          description: "Invalid",
        },
      }),
    ).rejects.toThrow();
  });
});
