import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { getRequestContext } from "../../common/context/request-context";
import { PrismaService } from "../prisma/prisma.service";

type TransactionClient = Prisma.TransactionClient;

export interface AuditRecordInput {
  organizationId?: string | null;
  actorUserId?: string | null;
  actorMembershipId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditRecordInput, tx?: TransactionClient): Promise<void> {
    const client = tx ?? this.prisma;
    const requestId = getRequestContext()?.requestId;

    await client.auditLog.create({
      data: {
        organizationId: input.organizationId ?? null,
        actorUserId: input.actorUserId ?? null,
        actorMembershipId: input.actorMembershipId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata: input.metadata ?? {},
        requestId: requestId ?? null,
        ipAddress: input.ipAddress ?? null,
      },
    });
  }
}
