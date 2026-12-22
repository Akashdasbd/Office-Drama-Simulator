"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Medal } from "lucide-react";
import { api } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/layout/page";

interface LeaderboardEntry {
  membershipId: string;
  name: string;
  points: number;
  awardWins: number;
}

export default function LeaderboardPage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading } = useQuery({
    queryKey: ["org", id, "leaderboard"],
    queryFn: async () => {
      const result = await api.get<{ items: LeaderboardEntry[] }>(`/organizations/${id}/leaderboard`);
      return result.items;
    },
  });

  return (
    <PageContainer>
      <PageHeader title="Leaderboard" description="Who is winning the office drama this season?" />

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : (data ?? []).length === 0 ? (
        <EmptyState icon={<Medal className="h-10 w-10" />} title="No scores yet" description="Finalize a round to award the first points." />
      ) : (
        <Card>
          <CardContent className="divide-y divide-slate-100">
            {(data ?? []).map((entry, index) => (
              <div key={entry.membershipId} className="flex items-center gap-3 py-4">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-700">
                  {index + 1}
                </span>
                <span className="flex-1 font-medium text-slate-800">{entry.name}</span>
                <span className="text-xs text-slate-400">{entry.awardWins} wins</span>
                <span className="w-16 text-right font-semibold text-slate-900">{entry.points} pts</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
