"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Award as AwardIcon } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { useAuthStore, activeMembership } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/layout/page";

interface AwardItem {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  category: string | null;
  points: number;
  isActive: boolean;
}

export default function AwardsPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { memberships, activeOrganizationId } = useAuthStore();
  const membership = activeMembership({ memberships, activeOrganizationId });
  const canWrite = membership?.role === "OWNER" || membership?.role === "ADMIN" || membership?.role === "SUPER_ADMIN";

  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", description: "", points: "10", icon: "" });

  const { data, isLoading } = useQuery({
    queryKey: ["org", id, "awards"],
    queryFn: async () => {
      const result = await api.get<{ items: AwardItem[] }>(`/organizations/${id}/awards`);
      return result.items;
    },
  });

  const createAward = useMutation({
    mutationFn: () =>
      api.post<AwardItem>(`/organizations/${id}/awards`, {
        name: form.name.trim(),
        description: form.description.trim(),
        points: Number(form.points) || 0,
        ...(form.icon.trim() ? { icon: form.icon.trim() } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", id, "awards"] });
      setForm({ name: "", description: "", points: "10", icon: "" });
      setShowForm(false);
      setError(null);
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Failed to create award"),
  });

  const toggleActive = useMutation({
    mutationFn: (award: AwardItem) =>
      api.patch<AwardItem>(`/organizations/${id}/awards/${award.id}`, { isActive: !award.isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["org", id, "awards"] }),
  });

  return (
    <PageContainer>
      <PageHeader
        title="Awards"
        description="Playful categories your team can compete for."
        actions={
          canWrite ? (
            <Button onClick={() => setShowForm((v) => !v)}>
              <Plus className="h-4 w-4" /> New award
            </Button>
          ) : undefined
        }
      />

      {showForm ? (
        <Card className="mb-6 max-w-xl">
          <CardHeader>
            <CardTitle>Create award</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                createAward.mutate();
              }}
            >
              <div>
                <label htmlFor="award-name" className="mb-1 block text-sm font-medium text-slate-700">
                  Name
                </label>
                <Input
                  id="award-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Meeting Survivor"
                  required
                />
              </div>
              <div>
                <label htmlFor="award-description" className="mb-1 block text-sm font-medium text-slate-700">
                  Description
                </label>
                <Textarea
                  id="award-description"
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Survives the most meetings without losing sanity."
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="award-points" className="mb-1 block text-sm font-medium text-slate-700">
                    Points
                  </label>
                  <Input
                    id="award-points"
                    type="number"
                    min={0}
                    value={form.points}
                    onChange={(e) => setForm({ ...form, points: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="award-icon" className="mb-1 block text-sm font-medium text-slate-700">
                    Icon (optional)
                  </label>
                  <Input
                    id="award-icon"
                    value={form.icon}
                    onChange={(e) => setForm({ ...form, icon: e.target.value })}
                    placeholder="crown"
                  />
                </div>
              </div>
              {error ? <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}
              <Button type="submit" disabled={createAward.isPending}>
                {createAward.isPending ? "Creating…" : "Create award"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          icon={<AwardIcon className="h-10 w-10" />}
          title="No awards yet"
          description="Create a playful award to kick off the next round."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(data ?? []).map((award) => (
            <Card key={award.id}>
              <CardHeader className="flex items-start justify-between gap-2">
                <CardTitle className="text-base">{award.name}</CardTitle>
                <Badge tone={award.isActive ? "green" : "slate"}>{award.isActive ? "Active" : "Inactive"}</Badge>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-slate-600">{award.description}</p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-sm font-semibold text-violet-700">{award.points} pts</span>
                  {canWrite ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => toggleActive.mutate(award)}
                      disabled={toggleActive.isPending}
                    >
                      {award.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
