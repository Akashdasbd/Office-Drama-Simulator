import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { hash } from "@node-rs/argon2";

const rootEnvPath = resolve(process.cwd(), "../../.env");

if (existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}

const prisma = new PrismaClient();

const SEED_PASSWORD = "Password123!";

const ACME_ORG_ID = "00000000-0000-4000-8000-000000000001";
const GLOBEX_ORG_ID = "00000000-0000-4000-8000-000000000002";

const SEED_USER_EMAILS = [
  "owner@officedrama.local",
  "manager@officedrama.local",
  "tamim@officedrama.local",
  "nusrat@officedrama.local",
  "rakib@officedrama.local",
  "mehedi@officedrama.local",
  "sadia@officedrama.local",
  "arif@officedrama.local",
  "owner@globex.local",
];

async function seed(): Promise<void> {
  const passwordHash = await hash(SEED_PASSWORD, {
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  await prisma.vote.deleteMany({
    where: { organization: { slug: { in: ["acme-tech", "globex-labs"] } } },
  });
  await prisma.votingResult.deleteMany({
    where: { organization: { slug: { in: ["acme-tech", "globex-labs"] } } },
  });
  await prisma.pointTransaction.deleteMany({
    where: { organization: { slug: { in: ["acme-tech", "globex-labs"] } } },
  });
  await prisma.nomination.deleteMany({
    where: { organization: { slug: { in: ["acme-tech", "globex-labs"] } } },
  });
  await prisma.votingRound.deleteMany({
    where: { organization: { slug: { in: ["acme-tech", "globex-labs"] } } },
  });
  await prisma.award.deleteMany({
    where: { organization: { slug: { in: ["acme-tech", "globex-labs"] } } },
  });
  await prisma.notification.deleteMany({
    where: { organization: { slug: { in: ["acme-tech", "globex-labs"] } } },
  });
  await prisma.auditLog.deleteMany({
    where: { organization: { slug: { in: ["acme-tech", "globex-labs"] } } },
  });
  await prisma.outboxEvent.deleteMany({
    where: { organization: { slug: { in: ["acme-tech", "globex-labs"] } } },
  });
  await prisma.organizationMembership.deleteMany({
    where: { organization: { slug: { in: ["acme-tech", "globex-labs"] } } },
  });
  await prisma.department.deleteMany({
    where: { organization: { slug: { in: ["acme-tech", "globex-labs"] } } },
  });
  await prisma.organization.deleteMany({
    where: { slug: { in: ["acme-tech", "globex-labs"] } },
  });
  await prisma.user.deleteMany({
    where: { email: { in: SEED_USER_EMAILS } },
  });

  const owner = await prisma.user.create({
    data: {
      email: "owner@officedrama.local",
      name: "Tanim Rahman",
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const manager = await prisma.user.create({
    data: {
      email: "manager@officedrama.local",
      name: "Farzana Karim",
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const employees = await Promise.all(
    [
      ["tamim@officedrama.local", "Tamim Rahman"],
      ["nusrat@officedrama.local", "Nusrat Jahan"],
      ["rakib@officedrama.local", "Rakib Al Hasan"],
      ["mehedi@officedrama.local", "Mehedi Hasan"],
      ["sadia@officedrama.local", "Sadia Afrin"],
      ["arif@officedrama.local", "Arif Hossain"],
    ].map(([email, name]) =>
      prisma.user.create({
        data: {
          email: email!,
          name: name!,
          passwordHash,
          emailVerifiedAt: new Date(),
        },
      }),
    ),
  );

  const globexOwner = await prisma.user.create({
    data: {
      email: "owner@globex.local",
      name: "Maya Chen",
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const acme = await prisma.organization.create({
    data: {
      id: ACME_ORG_ID,
      name: "Acme Tech",
      slug: "acme-tech",
      description: "A playful product and engineering team.",
      settings: { theme: "violet", featureFlags: { leaderboard: true } },
    },
  });

  const globex = await prisma.organization.create({
    data: {
      id: GLOBEX_ORG_ID,
      name: "Globex Labs",
      slug: "globex-labs",
      description: "Second tenant used to verify organization isolation.",
    },
  });

  const engineering = await prisma.department.create({
    data: {
      id: "00000000-0000-4000-8000-000000000101",
      organizationId: acme.id,
      name: "Engineering",
      description: "Builders, breakers, and bug fixers.",
      color: "#7c3aed",
    },
  });

  const product = await prisma.department.create({
    data: {
      id: "00000000-0000-4000-8000-000000000102",
      organizationId: acme.id,
      name: "Product",
      description: "Meeting survivors and roadmap guardians.",
      color: "#f59e0b",
    },
  });

  await prisma.department.createMany({
    data: [
      {
        id: "00000000-0000-4000-8000-000000000103",
        organizationId: acme.id,
        name: "Design",
        description: "Pixel-perfect drama.",
        color: "#ec4899",
      },
      {
        id: "00000000-0000-4000-8000-000000000104",
        organizationId: acme.id,
        name: "People Ops",
        description: "Keeping the workplace joyful.",
        color: "#14b8a6",
      },
    ],
  });

  const ownerMembership = await prisma.organizationMembership.create({
    data: {
      organizationId: acme.id,
      userId: owner.id,
      role: "OWNER",
      status: "ACTIVE",
      joinedAt: new Date(),
    },
  });

  const managerMembership = await prisma.organizationMembership.create({
    data: {
      organizationId: acme.id,
      userId: manager.id,
      role: "MANAGER",
      status: "ACTIVE",
      departmentId: product.id,
      joinedAt: new Date(),
    },
  });

  const employeeMemberships = await Promise.all(
    employees.map((employee, index) =>
      prisma.organizationMembership.create({
        data: {
          organizationId: acme.id,
          userId: employee.id,
          role: "EMPLOYEE",
          status: "ACTIVE",
          departmentId: index < 3 ? engineering.id : product.id,
          joinedAt: new Date(),
        },
      }),
    ),
  );

  await prisma.organizationMembership.create({
    data: {
      organizationId: globex.id,
      userId: globexOwner.id,
      role: "OWNER",
      status: "ACTIVE",
      joinedAt: new Date(),
    },
  });

  const awardSeeds: Array<[string, string, string, number]> = [
    ["Professional Tea Drinker", "For the one who lives on tea.", "tea", 10],
    ["Sleepy Head of the Year", "Most likely to be found napping at work.", "sleepy", 15],
    ["Bug Creator of the Month", "For turning simple tasks into complex bugs.", "bug", 20],
    ["Coffee Dependency Award", "Runs on coffee, not code.", "coffee", 10],
    ["Deadline Escaper", "Expert at avoiding deadlines.", "calendar", 20],
    ["Meeting Survivor", "Survives the most meetings without losing sanity.", "meetings", 15],
    ["Office Drama King", "Where there is drama, they are there.", "crown", 25],
  ];

  const awards = await Promise.all(
    awardSeeds.map(([name, description, icon, points]) =>
      prisma.award.create({
        data: {
          organizationId: acme.id,
          name,
          description,
          icon,
          points,
        },
      }),
    ),
  );

  const meetingSurvivor = awards.find((award) => award.name === "Meeting Survivor")!;
  const now = new Date();
  const votingRound = await prisma.votingRound.create({
    data: {
      organizationId: acme.id,
      awardId: meetingSurvivor.id,
      title: "Meeting Survivor",
      description: "Who survives the most meetings without losing sanity?",
      status: "VOTING_OPEN",
      nominationsStartAt: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000),
      nominationsEndAt: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
      startsAt: new Date(now.getTime() - 12 * 60 * 60 * 1000),
      endsAt: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
    },
  });

  const draftAward = awards.find((award) => award.name === "Deadline Escaper")!;
  await prisma.votingRound.create({
    data: {
      organizationId: acme.id,
      awardId: draftAward.id,
      title: "Deadline Escaper",
      description: "Upcoming round for the team's favorite deadline artist.",
      status: "DRAFT",
      startsAt: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000),
      endsAt: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000),
    },
  });

  const nomineeMemberships = employeeMemberships.slice(0, 4);
  const nominations = await Promise.all(
    nomineeMemberships.map((nominee, index) =>
      prisma.nomination.create({
        data: {
          organizationId: acme.id,
          roundId: votingRound.id,
          nomineeMembershipId: nominee.id,
          nominatorMembershipId: index % 2 === 0 ? ownerMembership.id : managerMembership.id,
          reason: [
            "Attends every meeting, even the most useless ones, and still keeps a straight face.",
            "Still sane after back-to-back meetings.",
            "Has a meeting for every small update.",
            "Professional note-taker and survivor.",
          ][index]!,
          status: "APPROVED",
          moderatedById: managerMembership.id,
          moderatedAt: new Date(),
          moderationNote: "Approved by management.",
        },
      }),
    ),
  );

  await prisma.nomination.create({
    data: {
      organizationId: acme.id,
      roundId: votingRound.id,
      nomineeMembershipId: employeeMemberships[4]!.id,
      nominatorMembershipId: employeeMemberships[5]!.id,
      reason: "Can turn any meeting into a comedy show.",
      status: "PENDING",
    },
  });

  const votes: Array<{ voter: string; nomination: string }> = [
    { voter: ownerMembership.id, nomination: nominations[1]!.id },
    { voter: managerMembership.id, nomination: nominations[0]!.id },
    { voter: employeeMemberships[0]!.id, nomination: nominations[2]!.id },
    { voter: employeeMemberships[1]!.id, nomination: nominations[0]!.id },
    { voter: employeeMemberships[2]!.id, nomination: nominations[0]!.id },
    { voter: employeeMemberships[3]!.id, nomination: nominations[2]!.id },
  ];

  for (const vote of votes) {
    await prisma.vote.create({
      data: {
        organizationId: acme.id,
        roundId: votingRound.id,
        nominationId: vote.nomination,
        voterMembershipId: vote.voter,
      },
    });
  }

  await prisma.notification.createMany({
    data: [
      {
        organizationId: acme.id,
        userId: owner.id,
        type: "VOTING_OPEN",
        title: "Voting is live",
        body: "Meeting Survivor voting round has started.",
      },
      {
        organizationId: acme.id,
        userId: owner.id,
        type: "NOMINATION_CREATED",
        title: "New nomination received",
        body: "Sadia Afrin was nominated for Meeting Survivor.",
      },
    ],
  });

  await prisma.auditLog.create({
    data: {
      organizationId: acme.id,
      actorUserId: owner.id,
      actorMembershipId: ownerMembership.id,
      action: "SEED_COMPLETED",
      entityType: "organization",
      entityId: acme.id,
      metadata: { source: "prisma/seed.ts" },
    },
  });

  console.log(`Seeded organizations: ${acme.slug}, ${globex.slug}`);
  console.log(`Seed users: ${SEED_USER_EMAILS.join(", ")}`);
  console.log(`Seed password: ${SEED_PASSWORD}`);
}

seed()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
