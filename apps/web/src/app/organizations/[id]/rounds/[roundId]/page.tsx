"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, X, Trophy, Vote } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { useAuthStore, activeMembership } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, statusTone } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer, PageHeader } from "@/components/layout/page";

interface RoundDetail {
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

interface NominationItem {
  id: string;
  nomineeMembershipId: string;
  nomineeName: string;
  nominatorName: string;
  reason: string;
  status: string;
  moderationNote: string | null;
}

interface MemberItem {
  id: string;
  name: string;
}

interface ResultItem {
  id: string;
  winnerName: string;
  voteCount: number;
  isTie: boolean;
  rank: number;
}

export default function RoundDetailPage() {
  const params = useParams<{ id: string; roundId: string }>();
  const { id, roundId } = params;
  const queryClient = useQueryClient();
  const { memberships, activeOrganizationId } = useAuthStore();
  const membership = activeMembership({ memberships, activeOrganizationId });
  const role = membership?.role;
  const canManage = role === "OWNER" || role === "ADMIN" || role === "MANAGER" || role === "SUPER_ADMIN";
  const canModerate = canManage;
  const canFinalize = role === "OWNER" || role === "ADMIN" || role === "MANAGER" || role === "SUPER_ADMIN";

  const [error, setError] = useState<string | null>(null);
  const [nomineeId, setNomineeId] = useState("");
  const [reason, setReason] = useState("");

  const roundKey = ["org", id, "round", roundId];
  const { data: round, isLoading } = useQuery({
    queryKey: roundKey,
    queryFn: () => api.get<RoundDetail>(`/organizations/${id}/rounds/${roundId}`),
  });

  const { data: nominations } = useQuery({
    queryKey: ["org", id, "round", roundId, "nominations"],
    queryFn: async () => {
      const result = await api.get<{ items: NominationItem[] }>(
        `/organizations/${id}/rounds/${roundId}/nominations`,
      );
      return result.items;
    },
    enabled: Boolean(round),
  });

  const { data: members } = useQuery({
    queryKey: ["org", id, "members"],
    queryFn: async () => {
      const result = await api.get<{ items: MemberItem[] }>(`/organizations/${id}/members`);
      return result.items;
    },
    enabled: Boolean(round),
  });

  const { data: results } = useQuery({
    queryKey: ["org", id, "round", roundId, "results"],
    queryFn: () => api.get<ResultItem[]>(`/organizations/${id}/rounds/${roundId}/results`),
    enabled: round?.status === "FINALIZED",
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: roundKey });
    queryClient.invalidateQueries({ queryKey: ["org", id, "round", roundId, "nominations"] });
    queryClient.invalidateQueries({ queryKey: ["org", id, "round", roundId, "results"] });
    queryClient.invalidateQueries({ queryKey: ["org", id, "rounds"] });
  };

  const transition = useMutation({
    mutationFn: (targetStatus: "NOMINATIONS_OPEN" | "VOTING_OPEN") =>
      api.post(`/organizations/${id}/rounds/${roundId}/open`, { targetStatus }),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Transition failed"),
  });

  const closeRound = useMutation({
    mutationFn: () => api.post(`/organizations/${id}/rounds/${roundId}/close`),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Close failed"),
  });

  const createNomination = useMutation({
    mutationFn: () =>
      api.post(`/organizations/${id}/rounds/${roundId}/nominations`, {
        nomineeMembershipId: nomineeId,
        reason: reason.trim(),
      }),
    onSuccess: () => {
      setNomineeId("");
      setReason("");
      setError(null);
      refresh();
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Nomination failed"),
  });

  const moderate = useMutation({
    mutationFn: (input: { nominationId: string; decision: "APPROVED" | "REJECTED" }) =>
      api.post(`/organizations/${id}/rounds/${roundId}/nominations/${input.nominationId}/moderate`, {
        decision: input.decision,
      }),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Moderation failed"),
  });

  const castVote = useMutation({
    mutationFn: (nominationId: string) =>
      api.post(`/organizations/${id}/rounds/${roundId}/vote`, { nominationId }),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Vote failed"),
  });

  const finalize = useMutation({
    mutationFn: () => api.post(`/organizations/${id}/rounds/${roundId}/finalize`),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Finalization failed"),
  });

  if (isLoading || !round) {
    return (
      <PageContainer>
        <Skeleton className="h-32" />
      </PageContainer>
    );
  }

  const approved = (nominations ?? []).filter((n) => n.status === "APPROVED");
  const pending = (nominations ?? []).filter((n) => n.status === "PENDING");

  return (
    <PageContainer>
      <Link href={`/organizations/${id}/rounds`} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Back to rounds
      </Link>

      <PageHeader
        title={round.title}
        description={round.description ?? undefined}
        actions={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              {round.status === "DRAFT" ? (
                <Button onClick={() => transition.mutate("NOMINATIONS_OPEN")} disabled={transition.isPending}>
                  Open nominations
                </Button>
              ) : null}
              {round.status === "NOMINATIONS_OPEN" ? (
                <Button onClick={() => transition.mutate("VOTING_OPEN")} disabled={transition.isPending}>
                  Open voting
                </Button>
              ) : null}
              {round.status === "NOMINATIONS_CLOSED" ? (
                <Button onClick={() => transition.mutate("VOTING_OPEN")} disabled={transition.isPending}>
                  Open voting
                </Button>
              ) : null}
              {round.status === "VOTING_OPEN" || round.status === "NOMINATIONS_OPEN" || round.status === "NOMINATIONS_CLOSED" ? (
                <Button variant="secondary" onClick={() => closeRound.mutate()} disabled={closeRound.isPending}>
                  Close phase
                </Button>
              ) : null}
              {round.status === "VOTING_CLOSED" && canFinalize ? (
                <Button onClick={() => finalize.mutate()} disabled={finalize.isPending}>
                  <Trophy className="h-4 w-4" /> Finalize results
                </Button>
              ) : null}
            </div>
          ) : undefined
        }
      />

      <div className="mb-6 flex items-center gap-2">
        <Badge tone={statusTone(round.status)}>{round.status.replace(/_/g, " ")}</Badge>
        <span className="text-sm text-slate-500">
          {round.nominationCount} nominations · {round.voteCount} votes · ends {new Date(round.endsAt).toLocaleString()}
        </span>
      </div>

      {error ? <div className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}

      {round.status === "FINALIZED" && results ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Final results</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-slate-100">
              {results.map((result) => (
                <div key={result.id} className="flex items-center gap-3 py-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">
                    {result.rank}
                  </span>
                  <span className="flex-1 font-medium text-slate-800">{result.winnerName}</span>
                  <span className="text-sm text-slate-600">{result.voteCount} votes</span>
                  {result.isTie ? <Badge tone="amber">Tie</Badge> : null}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {round.status === "NOMINATIONS_OPEN" ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Nominate a teammate</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                createNomination.mutate();
              }}
            >
              <select
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                value={nomineeId}
                onChange={(e) => setNomineeId(e.target.value)}
                required
              >
                <option value="">Select a member</option>
                {(members ?? []).map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
              <Textarea
                rows={2}
                placeholder="Why do they deserve this award?"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
              <Button type="submit" disabled={createNomination.isPending}>
                Submit nomination
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Approved nominations</CardTitle>
        </CardHeader>
        <CardContent>
          {approved.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No approved nominations yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {approved.map((nomination) => (
                <div key={nomination.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-slate-800">{nomination.nomineeName}</p>
                    <p className="text-sm text-slate-500">{nomination.reason}</p>
                    <p className="text-xs text-slate-400">nominated by {nomination.nominatorName}</p>
                  </div>
                  {round.status === "VOTING_OPEN" ? (
                    <Button size="sm" onClick={() => castVote.mutate(nomination.id)} disabled={castVote.isPending}>
                      <Vote className="h-4 w-4" /> Vote
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {canModerate && pending.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Pending moderation</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-slate-100">
              {pending.map((nomination) => (
                <div key={nomination.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-slate-800">{nomination.nomineeName}</p>
                    <p className="text-sm text-slate-500">{nomination.reason}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => moderate.mutate({ nominationId: nomination.id, decision: "APPROVED" })}
                      disabled={moderate.isPending}
                    >
                      <Check className="h-4 w-4" /> Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => moderate.mutate({ nominationId: nomination.id, decision: "REJECTED" })}
                      disabled={moderate.isPending}
                    >
                      <X className="h-4 w-4" /> Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </PageContainer>
  );
}
