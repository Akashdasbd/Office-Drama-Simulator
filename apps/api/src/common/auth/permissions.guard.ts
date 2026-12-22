import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AppError } from "../errors/app-error";
import type { AuthenticatedRequest } from "./authenticated-request";
import { hasPermission, PERMISSIONS_KEY, type Permission } from "./permissions";

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const membership = request.organizationMembership;
    if (!membership) {
      throw new AppError("ORGANIZATION_CONTEXT_MISSING", "Organization context is missing", 403);
    }

    const allowed = required.every((permission) => hasPermission(membership.role, permission));
    if (!allowed) {
      throw new AppError("FORBIDDEN", "You do not have permission to perform this action", 403);
    }

    return true;
  }
}
