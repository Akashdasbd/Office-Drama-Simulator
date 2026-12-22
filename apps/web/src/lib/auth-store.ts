import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { OrganizationRole } from "@office-drama/shared-types";

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  emailVerifiedAt: string | null;
}

export interface MembershipSummary {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  membershipId: string;
  role: OrganizationRole;
}

interface AuthState {
  user: SafeUser | null;
  memberships: MembershipSummary[];
  accessToken: string | null;
  activeOrganizationId: string | null;
  setSession: (session: {
    user: SafeUser;
    memberships: MembershipSummary[];
    accessToken: string;
  }) => void;
  setActiveOrganization: (organizationId: string | null) => void;
  setMemberships: (memberships: MembershipSummary[]) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      memberships: [],
      accessToken: null,
      activeOrganizationId: null,
      setSession: ({ user, memberships, accessToken }) =>
        set({ user, memberships, accessToken }),
      setActiveOrganization: (organizationId) =>
        set({ activeOrganizationId: organizationId }),
      setMemberships: (memberships) => set({ memberships }),
      clearSession: () =>
        set({ user: null, memberships: [], accessToken: null, activeOrganizationId: null }),
    }),
    {
      name: "office-drama-auth",
      partialize: (state) => ({
        user: state.user,
        memberships: state.memberships,
        accessToken: state.accessToken,
        activeOrganizationId: state.activeOrganizationId,
      }),
    },
  ),
);

export function activeMembership(state: {
  memberships: MembershipSummary[];
  activeOrganizationId: string | null;
}): MembershipSummary | null {
  if (!state.memberships || state.memberships.length === 0) {
    return null;
  }
  return (
    state.memberships.find((m) => m.organizationId === state.activeOrganizationId) ??
    state.memberships[0] ??
    null
  );
}
