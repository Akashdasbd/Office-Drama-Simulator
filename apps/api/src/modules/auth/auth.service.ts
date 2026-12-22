import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService, type JwtSignOptions } from "@nestjs/jwt";
import { MembershipStatus, Prisma, UserStatus } from "@prisma/client";
import { ConflictError, UnauthorizedError, ValidationDomainError } from "../../common/errors/app-error";
import { newUuid, normalizeEmail, parseDurationToMs, randomToken, sha256 } from "../../common/security/crypto.util";
import { PasswordService } from "../../common/security/password.service";
import { AuditService } from "../audit-logs/audit.service";
import { MailService } from "../mail/mail.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthResult, MembershipSummary, SafeUser } from "./auth.types";

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$ZHVtbXlzYWx0MTIzNDU2Nw$3bY2X7Yw5Y9n0N1k8H2g8g6V5Q5o3w2r1h0j2b4c6d8";

export interface SessionMetadata {
  userAgent?: string | null;
  ipAddress?: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  async register(input: { name: string; email: string; password: string }, metadata: SessionMetadata): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    const name = input.name.trim();

    if (name.length < 2) {
      throw new ValidationDomainError("VALIDATION_ERROR", "Name must be at least 2 characters");
    }

    this.assertPasswordPolicy(input.password);

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictError("EMAIL_ALREADY_EXISTS", "An account with this email already exists");
    }

    const passwordHash = await this.passwords.hash(input.password);
    const verificationToken = randomToken();

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email, name, passwordHash },
        select: { id: true, email: true, name: true, avatarUrl: true, emailVerifiedAt: true },
      });

      await tx.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(verificationToken),
          expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
        },
      });

      const session = await this.createSession(tx, user.id, metadata);
      await this.audit.record(
        {
          actorUserId: user.id,
          action: "auth.registered",
          entityType: "user",
          entityId: user.id,
          metadata: { email },
          ipAddress: metadata.ipAddress,
        },
        tx,
      );

      return { user, session };
    });

    await this.mail.sendVerificationEmail(email, verificationToken);

    return {
      user: result.user,
      memberships: [],
      accessToken: await this.signAccessToken(result.user.id, result.user.email),
      refreshToken: result.session.refreshToken,
      refreshExpiresAt: result.session.expiresAt,
    };
  }

  async login(
    input: { email: string; password: string; rememberMe?: boolean },
    metadata: SessionMetadata,
  ): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    const user = await this.prisma.user.findUnique({ where: { email } });

    const passwordValid = await this.passwords.verify(user?.passwordHash ?? DUMMY_PASSWORD_HASH, input.password);
    if (!user || !passwordValid) {
      throw new UnauthorizedError("INVALID_CREDENTIALS", "Invalid email or password");
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("ACCOUNT_UNAVAILABLE", "This account is not active");
    }

    const refreshTtl = input.rememberMe ? this.refreshTtlMs() : Math.min(this.refreshTtlMs(), 24 * 60 * 60 * 1000);
    const session = await this.prisma.$transaction(async (tx) => {
      const created = await this.createSession(tx, user.id, metadata, refreshTtl);
      await this.audit.record(
        {
          actorUserId: user.id,
          action: "auth.login",
          entityType: "user",
          entityId: user.id,
          ipAddress: metadata.ipAddress,
        },
        tx,
      );
      return created;
    });

    const memberships = await this.loadMemberships(user.id);

    return {
      user: this.toSafeUser(user),
      memberships,
      accessToken: await this.signAccessToken(user.id, user.email),
      refreshToken: session.refreshToken,
      refreshExpiresAt: session.expiresAt,
    };
  }

  async refresh(refreshToken: string | undefined, metadata: SessionMetadata): Promise<AuthResult> {
    if (!refreshToken) {
      throw new UnauthorizedError("INVALID_REFRESH_TOKEN", "Missing refresh token");
    }

    const tokenHash = sha256(refreshToken);
    const existing = await this.prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existing) {
      throw new UnauthorizedError("INVALID_REFRESH_TOKEN", "Invalid refresh token");
    }

    if (existing.revokedAt) {
      await this.prisma.refreshSession.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: "token_reuse_detected" },
      });
      throw new UnauthorizedError("REFRESH_TOKEN_REUSED", "Refresh token reuse detected; session family revoked");
    }

    if (existing.expiresAt <= new Date() || existing.user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("REFRESH_TOKEN_EXPIRED", "Refresh token is no longer valid");
    }

    const rotated = await this.prisma.$transaction(async (tx) => {
      const nextToken = randomToken();
      const nextExpiresAt = new Date(Date.now() + this.refreshTtlMs());
      const next = await tx.refreshSession.create({
        data: {
          userId: existing.userId,
          tokenHash: sha256(nextToken),
          familyId: existing.familyId,
          expiresAt: nextExpiresAt,
          userAgent: metadata.userAgent ?? existing.userAgent,
          ipAddress: metadata.ipAddress ?? existing.ipAddress,
          lastUsedAt: new Date(),
        },
      });
      await tx.refreshSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date(), revokedReason: "rotated", replacedBySessionId: next.id, lastUsedAt: new Date() },
      });

      return { refreshToken: nextToken, expiresAt: nextExpiresAt };
    });

    const memberships = await this.loadMemberships(existing.userId);

    return {
      user: this.toSafeUser(existing.user),
      memberships,
      accessToken: await this.signAccessToken(existing.user.id, existing.user.email),
      refreshToken: rotated.refreshToken,
      refreshExpiresAt: rotated.expiresAt,
    };
  }

  async logout(refreshToken: string | undefined, userId?: string): Promise<void> {
    if (refreshToken) {
      const session = await this.prisma.refreshSession.findUnique({ where: { tokenHash: sha256(refreshToken) } });
      if (session) {
        await this.prisma.refreshSession.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: "logout" },
        });
      }
    }

    if (userId) {
      await this.audit.record({
        actorUserId: userId,
        action: "auth.logout",
        entityType: "user",
        entityId: userId,
      });
    }
  }

  async me(userId: string): Promise<{ user: SafeUser; memberships: MembershipSummary[] }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, avatarUrl: true, emailVerifiedAt: true, status: true },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("ACCOUNT_UNAVAILABLE", "This account is not active");
    }

    return {
      user: this.toSafeUser(user),
      memberships: await this.loadMemberships(user.id),
    };
  }

  async verifyEmail(token: string): Promise<void> {
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: sha256(token) },
    });

    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new ValidationDomainError("INVALID_VERIFICATION_TOKEN", "Verification token is invalid or expired");
    }

    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      }),
    ]);
  }

  async resendVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedError();
    }
    if (user.emailVerifiedAt) {
      return;
    }

    const token = randomToken();
    await this.prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
      },
    });
    await this.mail.sendVerificationEmail(user.email, token);
  }

  async forgotPassword(emailInput: string): Promise<void> {
    const email = normalizeEmail(emailInput);
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || user.status !== UserStatus.ACTIVE) {
      return;
    }

    const token = randomToken();
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
      },
    });
    await this.mail.sendPasswordResetEmail(user.email, token);
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    this.assertPasswordPolicy(newPassword);

    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256(token) },
    });

    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new ValidationDomainError("INVALID_RESET_TOKEN", "Password reset token is invalid or expired");
    }

    const passwordHash = await this.passwords.hash(newPassword);

    await this.prisma.$transaction([
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      this.prisma.refreshSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: "password_reset" },
      }),
      this.prisma.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: new Date() },
      }),
    ]);
  }

  private assertPasswordPolicy(password: string): void {
    if (password.length < 10 || password.length > 128) {
      throw new ValidationDomainError("WEAK_PASSWORD", "Password must be between 10 and 128 characters");
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      throw new ValidationDomainError("WEAK_PASSWORD", "Password must include letters and numbers");
    }
  }

  private async createSession(
    tx: Prisma.TransactionClient,
    userId: string,
    metadata: SessionMetadata,
    ttlMs = this.refreshTtlMs(),
  ): Promise<{ refreshToken: string; expiresAt: Date }> {
    const refreshToken = randomToken();
    const expiresAt = new Date(Date.now() + ttlMs);

    await tx.refreshSession.create({
      data: {
        userId,
        tokenHash: sha256(refreshToken),
        familyId: newUuid(),
        expiresAt,
        userAgent: metadata.userAgent ?? null,
        ipAddress: metadata.ipAddress ?? null,
        lastUsedAt: new Date(),
      },
    });

    return { refreshToken, expiresAt };
  }

  private async loadMemberships(userId: string): Promise<MembershipSummary[]> {
    const memberships = await this.prisma.organizationMembership.findMany({
      where: {
        userId,
        status: MembershipStatus.ACTIVE,
        organization: { deletedAt: null },
      },
      include: { organization: { select: { id: true, name: true, slug: true } } },
      orderBy: { createdAt: "asc" },
    });

    return memberships.map((membership) => ({
      organizationId: membership.organizationId,
      organizationName: membership.organization.name,
      organizationSlug: membership.organization.slug,
      membershipId: membership.id,
      role: membership.role,
    }));
  }

  private async signAccessToken(userId: string, email: string): Promise<string> {
    return this.jwt.signAsync(
      { sub: userId, email, type: "access" },
      {
        secret: this.config.get<string>("JWT_ACCESS_SECRET"),
        expiresIn: this.config.get<string>("JWT_ACCESS_TTL", "15m") as JwtSignOptions["expiresIn"],
      },
    );
  }

  private refreshTtlMs(): number {
    return parseDurationToMs(this.config.get<string>("JWT_REFRESH_TTL", "7d"));
  }

  private toSafeUser(user: SafeUser): SafeUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      emailVerifiedAt: user.emailVerifiedAt,
    };
  }
}
