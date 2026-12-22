import type { OrganizationRole } from "@prisma/client";

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  emailVerifiedAt: Date | null;
}

export interface MembershipSummary {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  membershipId: string;
  role: OrganizationRole;
}

export interface AuthResult {
  user: SafeUser;
  memberships: MembershipSummary[];
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}
