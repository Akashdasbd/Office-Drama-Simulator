import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { OrganizationMembership } from "@prisma/client";
import { UnauthorizedError } from "../errors/app-error";
import type { AuthUser, AuthenticatedRequest } from "./authenticated-request";

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthUser => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!request.authUser) {
    throw new UnauthorizedError();
  }
  return request.authUser;
});

export const CurrentMembership = createParamDecorator(
  (_data: unknown, context: ExecutionContext): OrganizationMembership => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.organizationMembership) {
      throw new UnauthorizedError("ORGANIZATION_CONTEXT_MISSING", "Organization context is missing");
    }
    return request.organizationMembership;
  },
);
