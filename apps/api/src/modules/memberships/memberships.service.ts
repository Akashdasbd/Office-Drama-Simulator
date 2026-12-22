import { Injectable } from "@nestjs/common";
import { OrganizationRole, MembershipStatus, Prisma } from "@prisma/client";
import { ConflictError, ForbiddenError, NotFoundError, ValidationDomainError } from "../../common/errors/app-error";
import { canViewMemberEmails } from "../../common/auth/permissions";
import { AuditService } from "../audit-logs/audit.service";
import { PrismaService } from "../prisma/prisma.service";

export interface MemberListItem {
  id: string;
  userId: string;
  name: string;
  email?: string;
  avatarUrl: string | null;
  role: OrganizationRole;
  status: MembershipStatus;
  departmentId: string | null;
  joinedAt: Date | null;
}

@Injectable()
export class MembershipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    organizationId: string,
    actorRole: OrganizationRole,
    query: { page: number; pageSize: number; search?: string; role?: OrganizationRole; status?: MembershipStatus },
  ): Promise<{ items: MemberListItem[]; meta: { page: number; pageSize: number; total: number; totalPages: number } }> {
    const where: Prisma.OrganizationMembershipWhereInput = {
      organizationId,
      ...(query.role ? { role: query.role } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            user: {
              OR: [
                { name: { contains: query.search, mode: "insensitive" } },
                { email: { contains: query.search, mode: "insensitive" } },
              ],
            },
          }
        : {}),
    };

    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.organizationMembership.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
        orderBy: [{ role: "asc" }, { createdAt: "asc" }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.organizationMembership.count({ where }),
    ]);

    const showEmail = canViewMemberEmails(actorRole);

    return {
      items: rows.map((row) => ({
        id: row.id,
        userId: row.user.id,
        name: row.user.name,
        ...(showEmail ? { email: row.user.email } : {}),
        avatarUrl: row.user.avatarUrl,
        role: row.role,
        status: row.status,
        departmentId: row.departmentId,
        joinedAt: row.joinedAt,
      })),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    };
  }

  async addByEmail(
    organizationId: string,
    actorMembershipId: string,
    input: { email: string; role: OrganizationRole; departmentId?: string | null },
  ): Promise<MemberListItem> {
    if (input.role === OrganizationRole.OWNER || input.role === OrganizationRole.SUPER_ADMIN) {
      throw new ValidationDomainError("INVALID_ROLE", "Only an existing owner can transfer ownership");
    }

    const email = input.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundError("USER_NOT_FOUND", "No registered user was found for this email");
    }

    const existing = await this.prisma.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId, userId: user.id } },
    });

    if (existing && existing.status !== MembershipStatus.LEFT) {
      throw new ConflictError("MEMBERSHIP_ALREADY_EXISTS", "This user is already a member of the organization");
    }

    if (input.departmentId) {
      await this.assertDepartmentInOrganization(organizationId, input.departmentId);
    }

    const membership = await this.prisma.organizationMembership.upsert({
      where: { organizationId_userId: { organizationId, userId: user.id } },
      update: {
        role: input.role,
        status: MembershipStatus.ACTIVE,
        departmentId: input.departmentId ?? null,
        joinedAt: new Date(),
        leftAt: null,
      },
      create: {
        organizationId,
        userId: user.id,
        role: input.role,
        status: MembershipStatus.ACTIVE,
        departmentId: input.departmentId ?? null,
        joinedAt: new Date(),
      },
      include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
    });

    await this.audit.record({
      organizationId,
      actorMembershipId,
      actorUserId: await this.userIdForMembership(actorMembershipId),
      action: "membership.added",
      entityType: "organization_membership",
      entityId: membership.id,
      metadata: { userId: user.id, role: input.role },
    });

    return {
      id: membership.id,
      userId: membership.user.id,
      name: membership.user.name,
      email: membership.user.email,
      avatarUrl: membership.user.avatarUrl,
      role: membership.role,
      status: membership.status,
      departmentId: membership.departmentId,
      joinedAt: membership.joinedAt,
    };
  }

  async update(
    organizationId: string,
    membershipId: string,
    actor: { membershipId: string; role: OrganizationRole },
    input: { role?: OrganizationRole; status?: MembershipStatus; departmentId?: string | null },
  ): Promise<MemberListItem> {
    const target = await this.prisma.organizationMembership.findFirst({
      where: { id: membershipId, organizationId },
    });

    if (!target) {
      throw new NotFoundError("MEMBERSHIP_NOT_FOUND", "Membership not found");
    }

    const demotesOwner = input.role !== undefined && input.role !== OrganizationRole.OWNER;
    const deactivatesOwner =
      input.status !== undefined && input.status !== MembershipStatus.ACTIVE;

    if (target.role === OrganizationRole.OWNER && (demotesOwner || deactivatesOwner)) {
      await this.assertNotLastOwner(organizationId, target.id);
    }

    if (input.role === OrganizationRole.OWNER) {
      throw new ValidationDomainError("OWNERSHIP_TRANSFER_REQUIRED", "Use the ownership transfer endpoint");
    }

    if (target.id === actor.membershipId && (input.status || input.role)) {
      if (input.status === MembershipStatus.LEFT || input.status === MembershipStatus.SUSPENDED) {
        throw new ForbiddenError("SELF_MEMBERSHIP_CHANGE_FORBIDDEN", "You cannot remove or suspend yourself");
      }
    }

    if (input.departmentId) {
      await this.assertDepartmentInOrganization(organizationId, input.departmentId);
    }

    const updated = await this.prisma.organizationMembership.update({
      where: { id: target.id },
      data: {
        ...(input.role ? { role: input.role } : {}),
        ...(input.status
          ? {
              status: input.status,
              ...(input.status === MembershipStatus.LEFT ? { leftAt: new Date() } : {}),
            }
          : {}),
        ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
      },
      include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
    });

    await this.audit.record({
      organizationId,
      actorMembershipId: actor.membershipId,
      action: "membership.updated",
      entityType: "organization_membership",
      entityId: updated.id,
      metadata: {
        changes: {
          ...(input.role ? { role: input.role } : {}),
          ...(input.status ? { status: input.status } : {}),
          ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
        },
      },
    });

    return {
      id: updated.id,
      userId: updated.user.id,
      name: updated.user.name,
      email: updated.user.email,
      avatarUrl: updated.user.avatarUrl,
      role: updated.role,
      status: updated.status,
      departmentId: updated.departmentId,
      joinedAt: updated.joinedAt,
    };
  }

  async remove(
    organizationId: string,
    membershipId: string,
    actor: { membershipId: string; role: OrganizationRole },
  ): Promise<void> {
    const target = await this.prisma.organizationMembership.findFirst({
      where: { id: membershipId, organizationId },
    });

    if (!target) {
      throw new NotFoundError("MEMBERSHIP_NOT_FOUND", "Membership not found");
    }

    if (target.id === actor.membershipId) {
      throw new ForbiddenError("SELF_REMOVAL_FORBIDDEN", "You cannot remove yourself");
    }

    if (target.role === OrganizationRole.OWNER) {
      throw new ForbiddenError("OWNER_REMOVAL_FORBIDDEN", "Transfer ownership before removing the owner");
    }

    await this.prisma.organizationMembership.update({
      where: { id: target.id },
      data: { status: MembershipStatus.LEFT, leftAt: new Date() },
    });

    await this.audit.record({
      organizationId,
      actorMembershipId: actor.membershipId,
      action: "membership.removed",
      entityType: "organization_membership",
      entityId: target.id,
      metadata: { userId: target.userId },
    });
  }

  async transferOwnership(
    organizationId: string,
    actorMembershipId: string,
    newOwnerMembershipId: string,
  ): Promise<void> {
    const target = await this.prisma.organizationMembership.findFirst({
      where: { id: newOwnerMembershipId, organizationId, status: MembershipStatus.ACTIVE },
    });
    if (!target) {
      throw new NotFoundError("MEMBERSHIP_NOT_FOUND", "Target membership is not active in this organization");
    }
    if (target.id === actorMembershipId) {
      throw new ValidationDomainError("ALREADY_OWNER", "You already own this organization");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.organizationMembership.update({
        where: { id: actorMembershipId },
        data: { role: OrganizationRole.ADMIN },
      });
      await tx.organizationMembership.update({
        where: { id: target.id },
        data: { role: OrganizationRole.OWNER },
      });
      await this.audit.record(
        {
          organizationId,
          actorMembershipId,
          action: "organization.ownership_transferred",
          entityType: "organization_membership",
          entityId: target.id,
        },
        tx,
      );
    });
  }

  private async assertNotLastOwner(organizationId: string, membershipId: string): Promise<void> {
    const ownerCount = await this.prisma.organizationMembership.count({
      where: {
        organizationId,
        role: OrganizationRole.OWNER,
        status: MembershipStatus.ACTIVE,
        id: { not: membershipId },
      },
    });
    if (ownerCount === 0) {
      throw new ConflictError("LAST_OWNER", "An organization must retain at least one active owner");
    }
  }

  private async assertDepartmentInOrganization(organizationId: string, departmentId: string): Promise<void> {
    const department = await this.prisma.department.findFirst({
      where: { id: departmentId, organizationId },
      select: { id: true },
    });
    if (!department) {
      throw new ValidationDomainError("INVALID_DEPARTMENT", "Department does not belong to this organization");
    }
  }

  private async userIdForMembership(membershipId: string): Promise<string | null> {
    const membership = await this.prisma.organizationMembership.findUnique({
      where: { id: membershipId },
      select: { userId: true },
    });
    return membership?.userId ?? null;
  }
}
