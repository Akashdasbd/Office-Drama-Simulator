"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { PartyPopper } from "lucide-react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, statusTone } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/layout/page";

interface RoundItem {
  id: string;
  title: string;
  status: string;
  nominationCount: number;
}

interface NominationItem {
  id: string;
  nomineeName: string;
  nominatorName: string;
  reason: string;
  status: string;
}

export default function NominationsPage() {
  const { id } = useParams<{ id: string }>();

  const { data: rounds, isLoading } = useQuery({
    queryKey: ["org", id, "rounds"],
    queryFn: async () => {
      const result = await api.get<{ items: RoundItem[] }>(`/organizations/${id}/rounds`);
      return result.items;
    },
  });

  const activeRound = (rounds ?? []).find((r) =>
    ["NOMINATIONS_OPEN", "NOMINATIONS_CLOSED", "VOTING_OPEN", "VOTING_CLOSED", "FINALIZED"].includes(r.status),
  );

  const { data: nominations } = useQuery({
    queryKey: ["org", id, "round", activeRound?.id, "nominations"],
    queryFn: async () => {
      const result = await api.get<{ items: NominationItem[] }>(
        `/organizations/${id}/rounds/${activeRound!.id}/nominations`,
      );
      return result.items;
    },
    enabled: Boolean(activeRound),
  });

  return (
    <PageContainer>
      <PageHeader
        title="Nominations"
        description="Nominations submitted for the current round."
        actions={
          activeRound ? (
            <Link
              href={`/organizations/${id}/rounds/${activeRound.id}`}
              className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700"
            >
              Open round
            </Link>
          ) : undefined
        }
      />

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : !activeRound ? (
        <EmptyState
          icon={<PartyPopper className="h-10 w-10" />}
          title="No active round"
          description="Create a round and open nominations to start collecting them."
        />
      ) : (nominations ?? []).length === 0 ? (
        <EmptyState
          icon={<PartyPopper className="h-10 w-10" />}
          title="No nominations yet"
          description={`No one has been nominated for ${activeRound.title} yet.`}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{activeRound.title}</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100">
            {(nominations ?? []).map((nomination) => (
              <div key={nomination.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-slate-800">{nomination.nomineeName}</p>
                  <p className="text-sm text-slate-500">{nomination.reason}</p>
                  <p className="text-xs text-slate-400">nominated by {nomination.nominatorName}</p>
                </div>
                <Badge tone={statusTone(nomination.status)}>{nomination.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
