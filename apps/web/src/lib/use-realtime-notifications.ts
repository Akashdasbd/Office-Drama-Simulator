"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { connectSocket } from "@/lib/socket";
import { useAuthStore } from "@/lib/auth-store";

/**
 * Listens for realtime notification events on the authenticated socket and
 * refreshes the notifications + counts queries. Mount inside the app shell
 * (or any protected layout) so it is active for every org-scoped page.
 */
export function useRealtimeNotifications(): void {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);

  useEffect(() => {
    if (!accessToken || !user) {
      return;
    }

    const socket = connectSocket(accessToken);

    const onNotification = (payload: unknown) => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["notifications", "counts"] });
      window.dispatchEvent(new CustomEvent("office-drama:notification", { detail: payload }));
    };

    socket.on("notification:new", onNotification);
    return () => {
      socket.off("notification:new", onNotification);
    };
  }, [accessToken, user, queryClient]);
}
