"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, CalendarClock } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { useAuthStore, activeMembership } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, statusTone } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/layout/page";

interface RoundItem {
  id: string;
  awardId: string;
  title: string;
  description: string | null;
  status: string;
  startsAt: string;
  endsAt: string;
  nominationCount: number;
  voteCount: number;
}

interface AwardItem {
  id: string;
  name: string;
}

function toLocalInput(date: Date): string {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

export default function RoundsPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { memberships, activeOrganizationId } = useAuthStore();
  const membership = activeMembership({ memberships, activeOrganizationId });
  const canWrite =
    membership?.role === "OWNER" ||
    membership?.role === "ADMIN" ||
    membership?.role === "MANAGER" ||
    membership?.role === "SUPER_ADMIN";

  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    awardId: "",
    title: "",
    description: "",
    startsAt: toLocalInput(new Date(Date.now() - 60_000)),
    endsAt: toLocalInput(new Date(Date.now() + 7 * 86_400_000)),
  });

  const { data: rounds, isLoading } = useQuery({
    queryKey: ["org", id, "rounds"],
    queryFn: async () => {
      const result = await api.get<{ items: RoundItem[] }>(`/organizations/${id}/rounds`);
      return result.items;
    },
  });

  const { data: awards } = useQuery({
    queryKey: ["org", id, "awards"],
    queryFn: async () => {
      const result = await api.get<{ items: AwardItem[] }>(`/organizations/${id}/awards`);
      return result.items;
    },
  });

  const createRound = useMutation({
    mutationFn: () =>
      api.post<RoundItem>(`/organizations/${id}/rounds`, {
        awardId: form.awardId,
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: new Date(form.endsAt).toISOString(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", id, "rounds"] });
      setForm((prev) => ({ ...prev, title: "", description: "" }));
      setShowForm(false);
      setError(null);
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Failed to create round"),
  });

  return (
    <PageContainer>
      <PageHeader
        title="Voting rounds"
        description="Time-boxed competitions tied to an award."
        actions={
          canWrite ? (
            <Button onClick={() => setShowForm((v) => !v)}>
              <Plus className="h-4 w-4" /> New round
            </Button>
          ) : undefined
        }
      />

      {showForm ? (
        <Card className="mb-6 max-w-xl">
          <CardHeader>
            <CardTitle>Create round</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                createRound.mutate();
              }}
            >
              <div>
                <label htmlFor="round-award" className="mb-1 block text-sm font-medium text-slate-700">
                  Award
                </label>
                <select
                  id="round-award"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  value={form.awardId}
                  onChange={(e) => setForm({ ...form, awardId: e.target.value })}
                  required
                >
                  <option value="">Select an award</option>
                  {(awards ?? []).map((award) => (
                    <option key={award.id} value={award.id}>
                      {award.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="round-title" className="mb-1 block text-sm font-medium text-slate-700">
                  Title
                </label>
                <Input
                  id="round-title"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Meeting Survivor"
                  required
                />
              </div>
              <div>
                <label htmlFor="round-description" className="mb-1 block text-sm font-medium text-slate-700">
                  Description
                </label>
                <Textarea
                  id="round-description"
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="round-starts" className="mb-1 block text-sm font-medium text-slate-700">
                    Starts
                  </label>
                  <Input
                    id="round-starts"
                    type="datetime-local"
                    value={form.startsAt}
                    onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="round-ends" className="mb-1 block text-sm font-medium text-slate-700">
                    Ends
                  </label>
                  <Input
                    id="round-ends"
                    type="datetime-local"
                    value={form.endsAt}
                    onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
                    required
                  />
                </div>
              </div>
              {error ? <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}
              <Button type="submit" disabled={createRound.isPending}>
                {createRound.isPending ? "Creating…" : "Create round"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : (rounds ?? []).length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-10 w-10" />}
          title="No rounds yet"
          description="Create a round to open nominations and voting."
        />
      ) : (
        <div className="space-y-3">
          {(rounds ?? []).map((round) => (
            <Link key={round.id} href={`/organizations/${id}/rounds/${round.id}`}>
              <Card className="transition-shadow hover:shadow-md">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-slate-900">{round.title}</h3>
                      <Badge tone={statusTone(round.status)}>{round.status.replace(/_/g, " ")}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">{round.description ?? "No description"}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {round.nominationCount} nominations · {round.voteCount} votes · ends{" "}
                      {new Date(round.endsAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
