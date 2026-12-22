"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Plus, Trash2 } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { useAuthStore, activeMembership } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/layout/page";

interface DepartmentItem {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
}

export default function DepartmentsPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { memberships, activeOrganizationId } = useAuthStore();
  const membership = activeMembership({ memberships, activeOrganizationId });
  const canWrite =
    membership?.role === "OWNER" || membership?.role === "ADMIN" || membership?.role === "SUPER_ADMIN";

  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", description: "", color: "#7c3aed" });

  const { data, isLoading } = useQuery({
    queryKey: ["org", id, "departments"],
    queryFn: async () => {
      const result = await api.get<{ items: DepartmentItem[] }>(`/organizations/${id}/departments`);
      return result.items;
    },
  });

  const createDepartment = useMutation({
    mutationFn: () =>
      api.post<DepartmentItem>(`/organizations/${id}/departments`, {
        name: form.name.trim(),
        ...(form.description.trim() ? { description: form.description.trim() } : {}),
        color: form.color,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", id, "departments"] });
      setForm({ name: "", description: "", color: "#7c3aed" });
      setShowForm(false);
      setError(null);
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Failed to create department"),
  });

  const removeDepartment = useMutation({
    mutationFn: (departmentId: string) =>
      api.delete(`/organizations/${id}/departments/${departmentId}`),
    onSuccess: () => {
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["org", id, "departments"] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Failed to delete department"),
  });

  return (
    <PageContainer>
      <PageHeader
        title="Departments"
        description="Group your team into departments."
        actions={
          canWrite ? (
            <Button onClick={() => setShowForm((v) => !v)}>
              <Plus className="h-4 w-4" /> New department
            </Button>
          ) : undefined
        }
      />

      {error ? <div className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}

      {showForm ? (
        <Card className="mb-6 max-w-xl">
          <CardHeader>
            <CardTitle>Create department</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                createDepartment.mutate();
              }}
            >
              <div>
                <label htmlFor="department-name" className="mb-1 block text-sm font-medium text-slate-700">
                  Name
                </label>
                <Input
                  id="department-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Engineering"
                  required
                />
              </div>
              <div>
                <label htmlFor="department-description" className="mb-1 block text-sm font-medium text-slate-700">
                  Description (optional)
                </label>
                <Textarea
                  id="department-description"
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Builders, breakers, and bug fixers."
                />
              </div>
              <div>
                <label htmlFor="department-color" className="mb-1 block text-sm font-medium text-slate-700">
                  Color
                </label>
                <input
                  id="department-color"
                  type="color"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  className="h-10 w-20 cursor-pointer rounded-lg border border-slate-300"
                />
              </div>
              <Button type="submit" disabled={createDepartment.isPending}>
                {createDepartment.isPending ? "Creating…" : "Create department"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-10 w-10" />}
          title="No departments yet"
          description="Create a department to organize your team."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(data ?? []).map((department) => (
            <Card key={department.id}>
              <CardHeader className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: department.color ?? "#7c3aed" }}
                  />
                  <CardTitle className="text-base">{department.name}</CardTitle>
                </div>
                {canWrite ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${department.name}`}
                    onClick={() => removeDepartment.mutate(department.id)}
                    disabled={removeDepartment.isPending}
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent>
                <p className="text-sm text-slate-600">{department.description ?? "No description."}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
