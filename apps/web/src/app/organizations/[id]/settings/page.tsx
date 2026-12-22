"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiClientError } from "@/lib/api";
import { useAuthStore, activeMembership } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer, PageHeader } from "@/components/layout/page";

interface OrganizationDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  role?: string;
}

export default function SettingsPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { memberships, activeOrganizationId } = useAuthStore();
  const membership = activeMembership({ memberships, activeOrganizationId });
  const canEdit = membership?.role === "OWNER" || membership?.role === "ADMIN" || membership?.role === "SUPER_ADMIN";

  const [form, setForm] = useState({ name: "", slug: "", description: "" });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["org", id],
    queryFn: () => api.get<OrganizationDetail>(`/organizations/${id}`),
  });

  useEffect(() => {
    if (data) {
      setForm({ name: data.name, slug: data.slug, description: data.description ?? "" });
    }
  }, [data]);

  const update = useMutation({
    mutationFn: () =>
      api.patch<OrganizationDetail>(`/organizations/${id}`, {
        name: form.name.trim(),
        slug: form.slug.trim(),
        description: form.description.trim(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", id] });
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      setSaved(true);
      setError(null);
    },
    onError: (err) => {
      setSaved(false);
      setError(err instanceof ApiClientError ? err.message : "Failed to save settings");
    },
  });

  if (isLoading || !data) {
    return (
      <PageContainer>
        <Skeleton className="h-64" />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader title="Settings" description="Manage this organization's details." />

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Organization</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              setSaved(false);
              update.mutate();
            }}
          >
            <div>
              <label htmlFor="settings-name" className="mb-1 block text-sm font-medium text-slate-700">
                Name
              </label>
              <Input
                id="settings-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                disabled={!canEdit}
              />
            </div>
            <div>
              <label htmlFor="settings-slug" className="mb-1 block text-sm font-medium text-slate-700">
                Slug
              </label>
              <Input
                id="settings-slug"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                disabled={!canEdit}
              />
            </div>
            <div>
              <label htmlFor="settings-description" className="mb-1 block text-sm font-medium text-slate-700">
                Description
              </label>
              <Textarea
                id="settings-description"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                disabled={!canEdit}
              />
            </div>

            {error ? <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}
            {saved ? <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">Saved.</div> : null}

            {canEdit ? (
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? "Saving…" : "Save changes"}
              </Button>
            ) : (
              <p className="text-sm text-slate-500">Only owners and admins can edit organization settings.</p>
            )}
          </form>
        </CardContent>
      </Card>
    </PageContainer>
  );
}
