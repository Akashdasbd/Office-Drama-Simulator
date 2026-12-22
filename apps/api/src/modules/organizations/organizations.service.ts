import { Injectable } from "@nestjs/common";
import { MembershipStatus, OrganizationRole, Prisma } from "@prisma/client";
import { ConflictError, NotFoundError, ValidationDomainError } from "../../common/errors/app-error";
import { AuditService } from "../audit-logs/audit.service";
import { PrismaService } from "../prisma/prisma.service";

interface OrganizationView {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  settings: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
  role?: OrganizationRole;
}

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(
    userId: string,
    input: { name: string; slug: string; description?: string; settings?: Record<string, unknown> },
  ): Promise<OrganizationView> {
    const slug = input.slug.trim().toLowerCase();
    const existing = await this.prisma.organization.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictError("SLUG_ALREADY_EXISTS", "An organization with this slug already exists");
    }

    const settings = this.validateSettings(input.settings);

    const organization = await this.prisma.$transaction(async (tx) => {
      const created = await tx.organization.create({
        data: {
          name: input.name.trim(),
          slug,
          description: input.description?.trim() || null,
          settings,
        },
      });

      const membership = await tx.organizationMembership.create({
        data: {
          organizationId: created.id,
          userId,
          role: OrganizationRole.OWNER,
          status: MembershipStatus.ACTIVE,
          joinedAt: new Date(),
        },
      });

      await this.audit.record(
        {
          organizationId: created.id,
          actorUserId: userId,
          actorMembershipId: membership.id,
          action: "organization.created",
          entityType: "organization",
          entityId: created.id,
          metadata: { slug },
        },
        tx,
      );

      return created;
    });

    return { ...organization, role: OrganizationRole.OWNER };
  }

  async listForUser(
    userId: string,
    query: { page: number; pageSize: number; search?: string },
  ): Promise<{ items: OrganizationView[]; meta: Record<string, number> }> {
    const where: Prisma.OrganizationMembershipWhereInput = {
      userId,
      status: MembershipStatus.ACTIVE,
      organization: {
        deletedAt: null,
        ...(query.search ? { name: { contains: query.search, mode: "insensitive" } } : {}),
      },
    };

    const skip = (query.page - 1) * query.pageSize;
    const [memberships, total] = await this.prisma.$transaction([
      this.prisma.organizationMembership.findMany({
        where,
        include: { organization: true },
        orderBy: { createdAt: "asc" },
        skip,
        take: query.pageSize,
      }),
      this.prisma.organizationMembership.count({ where }),
    ]);

    return {
      items: memberships.map((membership) => ({
        id: membership.organization.id,
        name: membership.organization.name,
        slug: membership.organization.slug,
        description: membership.organization.description,
        settings: membership.organization.settings,
        createdAt: membership.organization.createdAt,
        updatedAt: membership.organization.updatedAt,
        role: membership.role,
      })),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    };
  }

  async get(organizationId: string, role: OrganizationRole): Promise<OrganizationView> {
    const organization = await this.prisma.organization.findFirst({
      where: { id: organizationId, deletedAt: null },
    });
    if (!organization) {
      throw new NotFoundError("ORGANIZATION_NOT_FOUND", "Organization not found");
    }
    return { ...organization, role };
  }

  async update(
    organizationId: string,
    actor: { userId: string; membershipId: string },
    input: { name?: string; slug?: string; description?: string; settings?: Record<string, unknown> },
  ): Promise<OrganizationView> {
    const organization = await this.prisma.organization.findFirst({
      where: { id: organizationId, deletedAt: null },
    });
    if (!organization) {
      throw new NotFoundError("ORGANIZATION_NOT_FOUND", "Organization not found");
    }

    if (input.slug && input.slug.trim().toLowerCase() !== organization.slug) {
      const duplicate = await this.prisma.organization.findUnique({
        where: { slug: input.slug.trim().toLowerCase() },
      });
      if (duplicate) {
        throw new ConflictError("SLUG_ALREADY_EXISTS", "An organization with this slug already exists");
      }
    }

    const updated = await this.prisma.organization.update({
      where: { id: organization.id },
      data: {
        ...(input.name ? { name: input.name.trim() } : {}),
        ...(input.slug ? { slug: input.slug.trim().toLowerCase() } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() || null } : {}),
        ...(input.settings !== undefined ? { settings: this.validateSettings(input.settings) } : {}),
      },
    });

    await this.audit.record({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      action: "organization.updated",
      entityType: "organization",
      entityId: organization.id,
      metadata: { fields: Object.keys(input) },
    });

    return updated;
  }

  private validateSettings(settings: Record<string, unknown> | undefined): Prisma.InputJsonValue {
    if (!settings) {
      return {};
    }

    if (JSON.stringify(settings).length > 10_000) {
      throw new ValidationDomainError("INVALID_SETTINGS", "Organization settings are too large");
    }

    return settings as Prisma.InputJsonValue;
  }
}
