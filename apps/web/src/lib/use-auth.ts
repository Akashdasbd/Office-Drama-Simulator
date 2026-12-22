"use client";

import { useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api, setAccessToken, setUnauthorizedHandler } from "@/lib/api";
import { useAuthStore, type MembershipSummary, type SafeUser } from "@/lib/auth-store";
import { disconnectSocket } from "@/lib/socket";
import { useQueryClient } from "@tanstack/react-query";

interface AuthApiResult {
  user: SafeUser;
  memberships: MembershipSummary[];
  accessToken: string;
}

export function useAuth() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, memberships, accessToken, setSession, clearSession, setActiveOrganization } = useAuthStore();

  // Keep the API client token in sync with the persisted store.
  useEffect(() => {
    setAccessToken(accessToken);
    if (accessToken) {
      localStorage.setItem("access_token", accessToken);
    } else {
      localStorage.removeItem("access_token");
    }
  }, [accessToken]);

  // Redirect to login when a request returns 401.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      setAccessToken(null);
      localStorage.removeItem("access_token");
      disconnectSocket();
      router.push("/login");
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession, router]);

  const applySession = useCallback(
    (session: AuthApiResult) => {
      setSession(session);
      setAccessToken(session.accessToken);
      localStorage.setItem("access_token", session.accessToken);
    },
    [setSession],
  );

  const login = useCallback(
    async (email: string, password: string, rememberMe?: boolean) => {
      const result = await api.post<AuthApiResult>("/auth/login", { email, password, rememberMe });
      applySession(result);
      return result;
    },
    [applySession],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const result = await api.post<AuthApiResult>("/auth/register", { name, email, password });
      applySession(result);
      return result;
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // best effort
    }
    clearSession();
    setAccessToken(null);
    localStorage.removeItem("access_token");
    disconnectSocket();
    queryClient.clear();
    router.push("/login");
  }, [clearSession, queryClient, router]);

  const refreshSession = useCallback(async () => {
    try {
      const result = await api.post<AuthApiResult>("/auth/refresh");
      applySession(result);
      return result;
    } catch {
      return null;
    }
  }, [applySession]);

  return { user, memberships, accessToken, login, register, logout, refreshSession, setActiveOrganization };
}
