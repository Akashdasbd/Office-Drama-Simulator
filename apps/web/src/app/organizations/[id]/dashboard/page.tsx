"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Trophy, Users, Award, Activity } from "lucide-react";
import { api } from "@/lib/api";
import { PageContainer, PageHeader } from "@/components/layout/page";
import { Card, CardContent, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface DashboardData {
  organization: { name: string; slug: string; description: string | null; role: string };
  awards: { total: number; active: number };
  members: { total: number };
  rounds: { total: number; open: number };
  leaderboard: { items: Array<{ name: string; points: number; awardWins: number }> };
}

export default function DashboardPage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading } = useQuery({
    queryKey: ["org", id, "dashboard"],
    queryFn: async (): Promise<DashboardData> => {
      const [organization, awards, members, rounds, leaderboard] = await Promise.all([
        api.get<{ name: string; slug: string; description: string | null; role: string }>(`/organizations/${id}`),
        api.get<{ items: Array<{ id: string; isActive: boolean }> }>(`/organizations/${id}/awards`),
        api.get<{ items: unknown[] }>(`/organizations/${id}/members`),
        api.get<{ items: Array<{ status: string }> }>(`/organizations/${id}/rounds`),
        api.get<{ items: Array<{ name: string; points: number; awardWins: number }> }>(`/organizations/${id}/leaderboard`),
      ]);

      return {
        organization,
        awards: { total: awards.items.length, active: awards.items.filter((a) => a.isActive).length },
        members: { total: members.items.length },
        rounds: {
          total: rounds.items.length,
          open: rounds.items.filter((r) => r.status === "VOTING_OPEN" || r.status === "NOMINATIONS_OPEN").length,
        },
        leaderboard,
      };
    },
  });

  if (isLoading || !data) {
    return (
      <PageContainer>
        <PageHeader title="Dashboard" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="mt-6 h-64" />
      </PageContainer>
    );
  }

  const stats = [
    { label: "Awards", value: data.awards.total, sub: `${data.awards.active} active`, icon: Award },
    { label: "Members", value: data.members.total, sub: "active employees", icon: Users },
    { label: "Rounds", value: data.rounds.total, sub: `${data.rounds.open} open`, icon: Activity },
    { label: "Leaderboard", value: data.leaderboard.items.length, sub: "ranked players", icon: Trophy },
  ];

  return (
    <PageContainer>
      <PageHeader title={data.organization.name} description={data.organization.description ?? `Slug: ${data.organization.slug}`} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-500">{stat.label}</p>
                <p className="mt-1 text-3xl font-bold text-slate-900">{stat.value}</p>
                <p className="mt-1 text-xs text-slate-400">{stat.sub}</p>
              </div>
              <stat.icon className="h-6 w-6 text-violet-400" />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <CardTitle className="px-5 pt-5">Leaderboard preview</CardTitle>
        <CardDescription className="px-5">Top performers this season</CardDescription>
        <CardContent className="px-5 pb-5">
          {data.leaderboard.items.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No points awarded yet. Finalize a round to get the board moving.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {data.leaderboard.items.slice(0, 5).map((entry, index) => (
                <div key={entry.name} className="flex items-center gap-3 py-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">
                    {index + 1}
                  </span>
                  <span className="flex-1 truncate text-sm font-medium text-slate-800">{entry.name}</span>
                  <span className="text-sm font-semibold text-slate-900">{entry.points} pts</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
