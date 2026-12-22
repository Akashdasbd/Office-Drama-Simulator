import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";

export function loadApiEnvironment(): void {
  const rootEnvPath = resolve(process.cwd(), "../../.env");
  if (existsSync(rootEnvPath)) {
    process.loadEnvFile(rootEnvPath);
  }
}

export function hasDatabaseUrl(): boolean {
  loadApiEnvironment();
  return Boolean(process.env.DATABASE_URL);
}

export function createTestPrismaClient(): PrismaClient {
  loadApiEnvironment();
  return new PrismaClient();
}

export async function cleanDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction([
    prisma.vote.deleteMany(),
    prisma.votingResult.deleteMany(),
    prisma.pointTransaction.deleteMany(),
    prisma.nomination.deleteMany(),
    prisma.votingRound.deleteMany(),
    prisma.award.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.outboxEvent.deleteMany(),
    prisma.organizationMembership.deleteMany(),
    prisma.department.deleteMany(),
    prisma.organization.deleteMany(),
    prisma.refreshSession.deleteMany(),
    prisma.emailVerificationToken.deleteMany(),
    prisma.passwordResetToken.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}
