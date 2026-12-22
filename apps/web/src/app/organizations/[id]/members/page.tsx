"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, UserPlus } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { useAuthStore, activeMembership } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, statusTone } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/layout/page";

interface MemberItem {
  id: string;
  name: string;
  email?: string;
  role: string;
  status: string;
  departmentId: string | null;
}

const ROLES = ["ADMIN", "MANAGER", "EMPLOYEE"] as const;

export default function MembersPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { memberships, activeOrganizationId } = useAuthStore();
  const membership = activeMembership({ memberships, activeOrganizationId });
  const canManage =
    membership?.role === "OWNER" || membership?.role === "ADMIN" || membership?.role === "SUPER_ADMIN";

  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("EMPLOYEE");
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["org", id, "members"],
    queryFn: async () => {
      const result = await api.get<{ items: MemberItem[] }>(`/organizations/${id}/members`);
      return result.items;
    },
  });

  const addMember = useMutation({
    mutationFn: () =>
      api.post<MemberItem>(`/organizations/${id}/members`, { email: email.trim(), role }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", id, "members"] });
      setEmail("");
      setRole("EMPLOYEE");
      setShowForm(false);
      setError(null);
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Failed to add member"),
  });

  const changeRole = useMutation({
    mutationFn: (input: { memberId: string; role: string }) =>
      api.patch<MemberItem>(`/organizations/${id}/members/${input.memberId}`, { role: input.role }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["org", id, "members"] }),
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Failed to update member"),
  });

  return (
    <PageContainer>
      <PageHeader
        title="Employees"
        description="Everyone in this organization and their roles."
        actions={
          canManage ? (
            <Button onClick={() => setShowForm((v) => !v)}>
              <UserPlus className="h-4 w-4" /> Add member
            </Button>
          ) : undefined
        }
      />

      {showForm ? (
        <Card className="mb-6 max-w-xl">
          <CardHeader>
            <CardTitle>Add existing user</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                addMember.mutate();
              }}
            >
              <div>
                <label htmlFor="member-email" className="mb-1 block text-sm font-medium text-slate-700">
                  Email
                </label>
                <Input
                  id="member-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="teammate@example.com"
                  required
                />
              </div>
              <div>
                <label htmlFor="member-role" className="mb-1 block text-sm font-medium text-slate-700">
                  Role
                </label>
                <select
                  id="member-role"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              {error ? <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}
              <Button type="submit" disabled={addMember.isPending}>
                <Plus className="h-4 w-4" /> Add member
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : (data ?? []).length === 0 ? (
        <EmptyState icon={<UserPlus className="h-10 w-10" />} title="No members yet" description="Invite teammates to join the fun." />
      ) : (
        <Card>
          <CardContent className="divide-y divide-slate-100">
            {(data ?? []).map((member) => (
              <div key={member.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-slate-800">{member.name}</p>
                  <p className="text-xs text-slate-400">{member.email ?? "Email hidden"}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={statusTone(member.status)}>{member.status}</Badge>
                  {canManage ? (
                    <select
                      className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs"
                      value={member.role}
                      onChange={(e) => changeRole.mutate({ memberId: member.id, role: e.target.value })}
                      disabled={changeRole.isPending}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                      {member.role === "OWNER" ? <option value="OWNER">OWNER</option> : null}
                    </select>
                  ) : (
                    <Badge tone="violet">{member.role}</Badge>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
