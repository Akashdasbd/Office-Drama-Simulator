import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { ConflictError, NotFoundError, ValidationDomainError } from "../../common/errors/app-error";
import { AuditService } from "../audit-logs/audit.service";
import { PrismaService } from "../prisma/prisma.service";

export interface AwardView {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  icon: string | null;
  category: string | null;
  points: number;
  isActive: boolean;
}

@Injectable()
export class AwardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    organizationId: string,
    query: { page: number; pageSize: number; search?: string; activeOnly?: boolean },
  ): Promise<{ items: AwardView[]; meta: Record<string, number> }> {
    const where: Prisma.AwardWhereInput = {
      organizationId,
      ...(query.activeOnly === true ? { isActive: true } : {}),
      ...(query.search ? { name: { contains: query.search, mode: "insensitive" } } : {}),
    };

    const skip = (query.page - 1) * query.pageSize;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.award.findMany({
        where,
        orderBy: [{ category: "asc" }, { name: "asc" }],
        skip,
        take: query.pageSize,
        select: {
          id: true,
          organizationId: true,
          name: true,
          description: true,
          icon: true,
          category: true,
          points: true,
          isActive: true,
        },
      }),
      this.prisma.award.count({ where }),
    ]);

    return {
      items,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    };
  }

  async get(organizationId: string, awardId: string): Promise<AwardView> {
    const award = await this.prisma.award.findFirst({
      where: { id: awardId, organizationId },
      select: {
        id: true,
        organizationId: true,
        name: true,
        description: true,
        icon: true,
        category: true,
        points: true,
        isActive: true,
      },
    });
    if (!award) {
      throw new NotFoundError("AWARD_NOT_FOUND", "Award not found");
    }
    return award;
  }

  async create(
    organizationId: string,
    actorMembershipId: string,
    input: CreateAwardInput,
  ): Promise<AwardView> {
    const name = input.name.trim();
    const existing = await this.prisma.award.findFirst({
      where: { organizationId, name: { equals: name, mode: "insensitive" } },
    });
    if (existing) {
      throw new ConflictError("AWARD_NAME_EXISTS", "An award with this name already exists");
    }

    if (input.points !== undefined && input.points < 0) {
      throw new ValidationDomainError("INVALID_POINTS", "Points cannot be negative");
    }

    const award = await this.prisma.award.create({
      data: {
        organizationId,
        name,
        description: input.description.trim(),
        icon: input.icon?.trim() || null,
        category: input.category?.trim() || null,
        points: input.points ?? 0,
        isActive: input.isActive ?? true,
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        description: true,
        icon: true,
        category: true,
        points: true,
        isActive: true,
      },
    });

    await this.audit.record({
      organizationId,
      actorMembershipId,
      action: "award.created",
      entityType: "award",
      entityId: award.id,
      metadata: { name: award.name },
    });

    return award;
  }

  async update(
    organizationId: string,
    awardId: string,
    actorMembershipId: string,
    input: Partial<CreateAwardInput>,
  ): Promise<AwardView> {
    const award = await this.prisma.award.findFirst({
      where: { id: awardId, organizationId },
    });
    if (!award) {
      throw new NotFoundError("AWARD_NOT_FOUND", "Award not found");
    }

    if (input.points !== undefined && input.points < 0) {
      throw new ValidationDomainError("INVALID_POINTS", "Points cannot be negative");
    }

    if (input.name && input.name.trim().toLowerCase() !== award.name.toLowerCase()) {
      const duplicate = await this.prisma.award.findFirst({
        where: {
          organizationId,
          id: { not: award.id },
          name: { equals: input.name.trim(), mode: "insensitive" },
        },
      });
      if (duplicate) {
        throw new ConflictError("AWARD_NAME_EXISTS", "An award with this name already exists");
      }
    }

    const updated = await this.prisma.award.update({
      where: { id: award.id },
      data: {
        ...(input.name ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() } : {}),
        ...(input.icon !== undefined ? { icon: input.icon?.trim() || null } : {}),
        ...(input.category !== undefined ? { category: input.category?.trim() || null } : {}),
        ...(input.points !== undefined ? { points: input.points } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        description: true,
        icon: true,
        category: true,
        points: true,
        isActive: true,
      },
    });

    await this.audit.record({
      organizationId,
      actorMembershipId,
      action: "award.updated",
      entityType: "award",
      entityId: updated.id,
      metadata: { fields: Object.keys(input) },
    });

    return updated;
  }
}

export interface CreateAwardInput {
  name: string;
  description: string;
  icon?: string;
  category?: string;
  points?: number;
  isActive?: boolean;
}
