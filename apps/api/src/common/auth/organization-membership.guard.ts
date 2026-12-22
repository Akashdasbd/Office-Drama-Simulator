import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { MembershipStatus } from "@prisma/client";
import { ForbiddenError } from "../errors/app-error";
import { setRequestAuthContext } from "../context/request-context";
import { PrismaService } from "../../modules/prisma/prisma.service";
import type { AuthenticatedRequest } from "./authenticated-request";

@Injectable()
export class OrganizationMembershipGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.authUser;
    if (!user) {
      throw new ForbiddenError();
    }

    const rawOrganizationId = request.params.id ?? request.params.organizationId;
    const organizationId = Array.isArray(rawOrganizationId) ? rawOrganizationId[0] : rawOrganizationId;

    if (!organizationId) {
      throw new ForbiddenError("ORGANIZATION_CONTEXT_MISSING", "Organization context is required");
    }

    const membership = await this.prisma.organizationMembership.findFirst({
      where: {
        organizationId,
        userId: user.id,
        status: MembershipStatus.ACTIVE,
        organization: { deletedAt: null },
      },
    });

    if (!membership) {
      throw new ForbiddenError("ORGANIZATION_ACCESS_DENIED", "You do not have access to this organization");
    }

    request.organizationMembership = membership;
    setRequestAuthContext({ organizationId: membership.organizationId });
    return true;
  }
}
