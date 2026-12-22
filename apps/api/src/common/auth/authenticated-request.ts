import type { OrganizationMembership } from "@prisma/client";
import type { Request } from "express";

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  organizationMembership?: OrganizationMembership;
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  type: "access";
  iat?: number;
  exp?: number;
}
