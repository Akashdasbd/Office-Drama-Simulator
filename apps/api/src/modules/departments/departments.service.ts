import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { ConflictError, NotFoundError } from "../../common/errors/app-error";
import { AuditService } from "../audit-logs/audit.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class DepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    organizationId: string,
    query: { page: number; pageSize: number; search?: string },
  ): Promise<{ items: Array<{ id: string; name: string; description: string | null; color: string | null }>; meta: Record<string, number> }> {
    const where: Prisma.DepartmentWhereInput = {
      organizationId,
      ...(query.search ? { name: { contains: query.search, mode: "insensitive" } } : {}),
    };

    const skip = (query.page - 1) * query.pageSize;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.department.findMany({
        where,
        orderBy: { name: "asc" },
        skip,
        take: query.pageSize,
        select: { id: true, name: true, description: true, color: true },
      }),
      this.prisma.department.count({ where }),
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

  async create(
    organizationId: string,
    actorMembershipId: string,
    input: { name: string; description?: string; color?: string },
  ): Promise<{ id: string; name: string; description: string | null; color: string | null }> {
    const name = input.name.trim();
    const existing = await this.prisma.department.findFirst({
      where: { organizationId, name: { equals: name, mode: "insensitive" } },
    });
    if (existing) {
      throw new ConflictError("DEPARTMENT_NAME_EXISTS", "A department with this name already exists");
    }

    const department = await this.prisma.department.create({
      data: {
        organizationId,
        name,
        description: input.description?.trim() || null,
        color: input.color ?? null,
      },
      select: { id: true, name: true, description: true, color: true },
    });

    await this.audit.record({
      organizationId,
      actorMembershipId,
      action: "department.created",
      entityType: "department",
      entityId: department.id,
      metadata: { name: department.name },
    });

    return department;
  }

  async update(
    organizationId: string,
    departmentId: string,
    actorMembershipId: string,
    input: { name?: string; description?: string; color?: string },
  ): Promise<{ id: string; name: string; description: string | null; color: string | null }> {
    const department = await this.prisma.department.findFirst({
      where: { id: departmentId, organizationId },
    });
    if (!department) {
      throw new NotFoundError("DEPARTMENT_NOT_FOUND", "Department not found");
    }

    if (input.name && input.name.trim().toLowerCase() !== department.name.toLowerCase()) {
      const duplicate = await this.prisma.department.findFirst({
        where: {
          organizationId,
          id: { not: department.id },
          name: { equals: input.name.trim(), mode: "insensitive" },
        },
      });
      if (duplicate) {
        throw new ConflictError("DEPARTMENT_NAME_EXISTS", "A department with this name already exists");
      }
    }

    const updated = await this.prisma.department.update({
      where: { id: department.id },
      data: {
        ...(input.name ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() || null } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
      },
      select: { id: true, name: true, description: true, color: true },
    });

    await this.audit.record({
      organizationId,
      actorMembershipId,
      action: "department.updated",
      entityType: "department",
      entityId: updated.id,
      metadata: { changes: input },
    });

    return updated;
  }

  async remove(organizationId: string, departmentId: string, actorMembershipId: string): Promise<void> {
    const department = await this.prisma.department.findFirst({
      where: { id: departmentId, organizationId },
    });
    if (!department) {
      throw new NotFoundError("DEPARTMENT_NOT_FOUND", "Department not found");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.organizationMembership.updateMany({
        where: { organizationId, departmentId: department.id },
        data: { departmentId: null },
      });
      await tx.department.delete({ where: { id: department.id } });
      await this.audit.record(
        {
          organizationId,
          actorMembershipId,
          action: "department.deleted",
          entityType: "department",
          entityId: department.id,
          metadata: { name: department.name },
        },
        tx,
      );
    });
  }
}
