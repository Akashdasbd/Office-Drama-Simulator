"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/layout/page";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export default function NotificationsPage() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const result = await api.get<{ items: NotificationItem[] }>("/notifications");
      return result.items;
    },
  });

  const markRead = useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const markAllRead = useMutation({
    mutationFn: () => api.patch("/notifications/read-all"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const unread = (data ?? []).filter((n) => !n.readAt).length;

  return (
    <PageContainer>
      <PageHeader
        title="Notifications"
        description="Updates from your organization."
        actions={
          unread > 0 ? (
            <Button variant="secondary" onClick={() => markAllRead.mutate()} disabled={markAllRead.isPending}>
              <CheckCheck className="h-4 w-4" /> Mark all read
            </Button>
          ) : undefined
        }
      />

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : (data ?? []).length === 0 ? (
        <EmptyState icon={<Bell className="h-10 w-10" />} title="No notifications" description="You're all caught up." />
      ) : (
        <Card>
          <CardContent className="divide-y divide-slate-100">
            {(data ?? []).map((notification) => (
              <div
                key={notification.id}
                className={`flex items-start gap-3 py-4 ${notification.readAt ? "opacity-60" : ""}`}
              >
                <span className={`mt-1 h-2 w-2 rounded-full ${notification.readAt ? "bg-slate-300" : "bg-violet-500"}`} />
                <div className="flex-1">
                  <p className="font-medium text-slate-800">{notification.title}</p>
                  <p className="text-sm text-slate-500">{notification.body}</p>
                  <p className="mt-1 text-xs text-slate-400">{new Date(notification.createdAt).toLocaleString()}</p>
                </div>
                {!notification.readAt ? (
                  <Button size="sm" variant="ghost" onClick={() => markRead.mutate(notification.id)} disabled={markRead.isPending}>
                    Mark read
                  </Button>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
