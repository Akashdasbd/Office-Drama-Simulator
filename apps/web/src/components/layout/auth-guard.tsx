"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/auth-store";
import { connectSocket } from "@/lib/socket";
import { useRealtimeNotifications } from "@/lib/use-realtime-notifications";
import { Skeleton } from "@/components/ui/skeleton";

export function AuthGuard({ children }: { children: ReactNode }) {
  useRealtimeNotifications();
  const router = useRouter();
  const params = useParams<{ id?: string }>();
  const { user, accessToken, memberships, setActiveOrganization } = useAuthStore();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const persisted = useAuthStore.getState();
    if (!persisted.user || !persisted.accessToken) {
      router.replace("/login");
      return;
    }
    setChecked(true);
  }, [router, user, accessToken]);

  useEffect(() => {
    const orgId = params?.id;
    if (!orgId) {
      return;
    }
    const persisted = useAuthStore.getState();
    const isMember = persisted.memberships.some((m) => m.organizationId === orgId);
    if (!isMember) {
      router.replace("/organizations");
      return;
    }
    setActiveOrganization(orgId);
  }, [params?.id, memberships, router, setActiveOrganization]);

  useEffect(() => {
    if (!accessToken || !user) {
      return;
    }
    const socket = connectSocket(accessToken);
    const orgId = params?.id;
    if (orgId) {
      const join = () => socket.emit("join-organization", { organizationId: orgId });
      if (socket.connected) {
        join();
      } else {
        socket.on("connect", join);
      }
    }
    return () => {
      socket.off("connect");
    };
  }, [accessToken, user, params?.id]);

  if (!checked) {
    return (
      <div className="space-y-4 p-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return <>{children}</>;
}
