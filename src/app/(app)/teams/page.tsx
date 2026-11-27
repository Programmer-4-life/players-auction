"use client";

import { useState } from "react";
import { Crown, Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/app-shell";
import { Avatar } from "@/components/common/avatar";
import { TeamFormDialog, type TeamFormValues } from "@/components/teams/team-form-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Card, EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api-client";
import type { CategoryDTO, TeamDTO } from "@/lib/dto";
import { formatMoney } from "@/lib/utils";

export default function TeamsPage() {
  const teams = useApi<{ items: TeamDTO[] }>("/api/teams");
  const cats = useApi<{ items: CategoryDTO[] }>("/api/categories");
  const [editing, setEditing] = useState<TeamDTO | "new" | null>(null);
  const [deleting, setDeleting] = useState<TeamDTO | null>(null);
  const items = teams.data?.items ?? [];

  async function save(v: TeamFormValues) {
    const body = {
      name: v.name,
      logoUrl: v.logoUrl,
      captainName: v.captainName,
      captainImageUrl: v.captainImageUrl,
      color: v.color,
      defaultBudget: v.budget,
      maxSquadSize: v.maxSquadSize,
      categoryBudgets: v.categoryBudgets,
    };
    if (editing && editing !== "new") await api(`/api/teams/${editing.id}`, { method: "PUT", body });
    else await api("/api/teams", { body });
    toast.success(editing === "new" ? "Team created" : "Team updated");
    await teams.refetch();
  }

  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Teams"
        description="Reusable teams and captains. Each auction takes its own copy, so edits here never rewrite history."
        actions={
          <Button variant="accent" onClick={() => setEditing("new")}>
            <Plus /> Add team
          </Button>
        }
      />

      {teams.error ? (
        <ErrorState message={teams.error} onRetry={() => teams.refetch(false)} />
      ) : teams.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="No teams yet"
          description="Create the teams that will compete — e.g. Abdullah XI, Furqan XI."
          action={
            <Button variant="accent" size="sm" onClick={() => setEditing("new")}>
              <Plus /> Add team
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((t) => (
            <Card key={t.id} className="overflow-hidden">
              <div className="h-20 p-4" style={{ background: `linear-gradient(120deg, ${t.color}, ${t.color}55)` }}>
                <div className="flex justify-end gap-1">
                  <Button size="icon-sm" variant="secondary" className="bg-black/30 text-white hover:bg-black/50" onClick={() => setEditing(t)} aria-label="Edit team">
                    <Pencil />
                  </Button>
                  <Button size="icon-sm" variant="secondary" className="bg-black/30 text-white hover:bg-black/50" onClick={() => setDeleting(t)} aria-label="Delete team">
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <div className="-mt-8 px-4 pb-4">
                <Avatar src={t.logoUrl} name={t.name} color={t.color} className="size-16 border-4 border-card text-lg" rounded="lg" />
                <h3 className="mt-2 font-display text-2xl font-extrabold uppercase leading-tight">{t.name}</h3>
                <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                  <Crown className="size-4 text-accent" />
                  {t.captainName || "No captain set"}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg bg-muted px-3 py-2">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">Default budget</p>
                    <p className="font-bold tabular">{formatMoney(t.defaultBudget)}</p>
                  </div>
                  <div className="rounded-lg bg-muted px-3 py-2">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">Max squad</p>
                    <p className="font-bold tabular">{t.maxSquadSize}</p>
                  </div>
                </div>
                {t.categoryBudgets.length > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Caps: {t.categoryBudgets.map((c) => `${c.category} ${c.maxBudget === null ? "—" : formatMoney(c.maxBudget)}`).join(" · ")}
                  </p>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <TeamFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === "new" ? "Add team" : "Edit team"}
        categories={(cats.data?.items ?? []).map((c) => c.name)}
        initial={editing && editing !== "new" ? { ...editing, budget: editing.defaultBudget } : undefined}
        onSubmit={save}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="The team is removed from your library. Auctions that used it keep their own copy."
        confirmLabel="Delete team"
        destructive
        onConfirm={async () => {
          try {
            await api(`/api/teams/${deleting!.id}`, { method: "DELETE" });
            toast.success("Team deleted");
            await teams.refetch();
          } catch (err) {
            toast.error(errorMessage(err));
          }
        }}
      />
    </>
  );
}
