"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, Plus } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/use-auth";
import { useAuthStore, type MembershipSummary } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/layout/page";
import { Skeleton } from "@/components/ui/skeleton";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

interface OrganizationListItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  role: "SUPER_ADMIN" | "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";
}

const createOrgSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  slug: z
    .string()
    .min(2)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers, and single hyphens only"),
});

type CreateOrgForm = z.infer<typeof createOrgSchema>;

export default function OrganizationsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { setMemberships, setActiveOrganization } = useAuthStore();
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["organizations"],
    queryFn: async () => {
      const result = await api.get<{ items: OrganizationListItem[] }>("/organizations");
      return result.items;
    },
  });

  const createOrg = useMutation({
    mutationFn: (values: CreateOrgForm) =>
      api.post<OrganizationListItem>("/organizations", values),
    onSuccess: async (org) => {
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      try {
        const session = await api.get<{ user: unknown; memberships: MembershipSummary[] }>("/auth/me");
        setMemberships(session.memberships);
      } catch {
        // best effort — the guard will re-fetch on the next session refresh
      }
      setActiveOrganization(org.id);
      router.push(`/organizations/${org.id}/dashboard`);
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Failed to create organization");
    },
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<CreateOrgForm>({
    resolver: zodResolver(createOrgSchema),
  });

  return (
    <PageContainer>
      <PageHeader
        title={`Welcome, ${user?.name?.split(" ")[0] ?? "there"}`}
        description="Pick an organization or start a new one."
        actions={
          <Button onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" /> New organization
          </Button>
        }
      />

      {showCreate ? (
        <Card className="mb-6 max-w-xl">
          <CardHeader>
            <CardTitle>Create organization</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit((values) => {
                createOrg.mutate(values);
                reset();
              })}
              className="space-y-4"
            >
              <div>
                <label htmlFor="org-name" className="mb-1 block text-sm font-medium text-slate-700">
                  Name
                </label>
                <Input id="org-name" placeholder="Acme Tech" {...register("name")} />
                {errors.name ? <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p> : null}
              </div>
              <div>
                <label htmlFor="org-slug" className="mb-1 block text-sm font-medium text-slate-700">
                  Slug
                </label>
                <Input id="org-slug" placeholder="acme-tech" {...register("slug")} />
                {errors.slug ? <p className="mt-1 text-xs text-rose-600">{errors.slug.message}</p> : null}
              </div>
              {error ? <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}
              <Button type="submit" disabled={createOrg.isPending}>
                {createOrg.isPending ? "Creating…" : "Create"}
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
          icon={<Building2 className="h-10 w-10" />}
          title="No organizations yet"
          description="Create your first organization to start awarding points."
          action={
            <Button onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4" /> Create organization
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(data ?? []).map((org) => (
            <button
              key={org.id}
              type="button"
              onClick={() => router.push(`/organizations/${org.id}/dashboard`)}
              className="text-left"
            >
              <Card className="h-full transition-shadow hover:shadow-md">
                <CardHeader className="flex items-center justify-between">
                  <CardTitle>{org.name}</CardTitle>
                  <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-medium text-violet-700">
                    {org.role}
                  </span>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-500">
                    {org.description ?? `Join ${org.name} for awards, nominations, and voting.`}
                  </p>
                  <p className="mt-2 text-xs text-slate-400">slug: {org.slug}</p>
                </CardContent>
              </Card>
            </button>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
