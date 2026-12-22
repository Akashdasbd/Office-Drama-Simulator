import { SetMetadata } from "@nestjs/common";
import { OrganizationRole } from "@prisma/client";

export type Permission =
  | "organization:read"
  | "organization:update"
  | "organization:manage_members"
  | "organization:transfer_ownership"
  | "department:read"
  | "department:write"
  | "award:read"
  | "award:write"
  | "round:read"
  | "round:write"
  | "nomination:read"
  | "nomination:create"
  | "nomination:moderate"
  | "vote:cast"
  | "result:read"
  | "result:finalize"
  | "leaderboard:read"
  | "notification:read"
  | "audit:read";

export const PERMISSIONS_KEY = "office-drama:permissions";

export const RequirePermissions = (...permissions: Permission[]) => SetMetadata(PERMISSIONS_KEY, permissions);

const ADMIN_PERMISSIONS: Permission[] = [
  "organization:read",
  "organization:update",
  "organization:manage_members",
  "department:read",
  "department:write",
  "award:read",
  "award:write",
  "round:read",
  "round:write",
  "nomination:read",
  "nomination:create",
  "nomination:moderate",
  "vote:cast",
  "result:read",
  "result:finalize",
  "leaderboard:read",
  "notification:read",
  "audit:read",
];

const MANAGER_PERMISSIONS: Permission[] = [
  "organization:read",
  "department:read",
  "award:read",
  "round:read",
  "round:write",
  "nomination:read",
  "nomination:create",
  "nomination:moderate",
  "vote:cast",
  "result:read",
  "result:finalize",
  "leaderboard:read",
  "notification:read",
];

const EMPLOYEE_PERMISSIONS: Permission[] = [
  "organization:read",
  "department:read",
  "award:read",
  "round:read",
  "nomination:read",
  "nomination:create",
  "vote:cast",
  "result:read",
  "leaderboard:read",
  "notification:read",
];

const OWNER_PERMISSIONS: Permission[] = [...ADMIN_PERMISSIONS, "organization:transfer_ownership"];

const SUPER_ADMIN_PERMISSIONS: Permission[] = ADMIN_PERMISSIONS;

const ROLE_PERMISSIONS: Record<OrganizationRole, Permission[]> = {
  [OrganizationRole.SUPER_ADMIN]: SUPER_ADMIN_PERMISSIONS,
  [OrganizationRole.OWNER]: OWNER_PERMISSIONS,
  [OrganizationRole.ADMIN]: ADMIN_PERMISSIONS,
  [OrganizationRole.MANAGER]: MANAGER_PERMISSIONS,
  [OrganizationRole.EMPLOYEE]: EMPLOYEE_PERMISSIONS,
};

export function hasPermission(role: OrganizationRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canViewMemberEmails(role: OrganizationRole): boolean {
  return role === OrganizationRole.OWNER || role === OrganizationRole.ADMIN || role === OrganizationRole.SUPER_ADMIN;
}

export function isOwnerLevel(role: OrganizationRole): boolean {
  return role === OrganizationRole.OWNER || role === OrganizationRole.SUPER_ADMIN;
}
