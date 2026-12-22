import { OrganizationRole } from "@prisma/client";
import { canViewMemberEmails, hasPermission, isOwnerLevel } from "./permissions";

describe("RBAC permission matrix", () => {
  it("allows employees to view, nominate, and vote", () => {
    expect(hasPermission(OrganizationRole.EMPLOYEE, "organization:read")).toBe(true);
    expect(hasPermission(OrganizationRole.EMPLOYEE, "nomination:create")).toBe(true);
    expect(hasPermission(OrganizationRole.EMPLOYEE, "vote:cast")).toBe(true);
  });

  it("prevents employees from managing members, awards, rounds, or moderating", () => {
    expect(hasPermission(OrganizationRole.EMPLOYEE, "organization:manage_members")).toBe(false);
    expect(hasPermission(OrganizationRole.EMPLOYEE, "award:write")).toBe(false);
    expect(hasPermission(OrganizationRole.EMPLOYEE, "round:write")).toBe(false);
    expect(hasPermission(OrganizationRole.EMPLOYEE, "nomination:moderate")).toBe(false);
    expect(hasPermission(OrganizationRole.EMPLOYEE, "audit:read")).toBe(false);
  });

  it("allows managers to run rounds and moderate nominations but not manage members or awards", () => {
    expect(hasPermission(OrganizationRole.MANAGER, "round:write")).toBe(true);
    expect(hasPermission(OrganizationRole.MANAGER, "nomination:moderate")).toBe(true);
    expect(hasPermission(OrganizationRole.MANAGER, "organization:manage_members")).toBe(false);
    expect(hasPermission(OrganizationRole.MANAGER, "award:write")).toBe(false);
  });

  it("allows admins to manage the organization but not transfer ownership", () => {
    expect(hasPermission(OrganizationRole.ADMIN, "organization:manage_members")).toBe(true);
    expect(hasPermission(OrganizationRole.ADMIN, "award:write")).toBe(true);
    expect(hasPermission(OrganizationRole.ADMIN, "organization:transfer_ownership")).toBe(false);
  });

  it("allows owners to transfer ownership", () => {
    expect(hasPermission(OrganizationRole.OWNER, "organization:transfer_ownership")).toBe(true);
    expect(isOwnerLevel(OrganizationRole.OWNER)).toBe(true);
    expect(isOwnerLevel(OrganizationRole.ADMIN)).toBe(false);
  });

  it("only exposes member emails to administrative roles", () => {
    expect(canViewMemberEmails(OrganizationRole.OWNER)).toBe(true);
    expect(canViewMemberEmails(OrganizationRole.ADMIN)).toBe(true);
    expect(canViewMemberEmails(OrganizationRole.MANAGER)).toBe(false);
    expect(canViewMemberEmails(OrganizationRole.EMPLOYEE)).toBe(false);
  });
});