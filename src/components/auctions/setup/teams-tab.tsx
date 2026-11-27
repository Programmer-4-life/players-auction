"use client";

import { useState } from "react";
import { Crown, Library, Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { LibraryPicker } from "@/components/auctions/library-picker";
import { Avatar } from "@/components/common/avatar";
import { TeamFormDialog, type TeamFormValues } from "@/components/teams/team-form-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, EmptyState } from "@/components/ui/primitives";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api-client";
import type { AuctionTeamDTO, TeamDTO } from "@/lib/dto";
import { formatMoney } from "@/lib/utils";
import type { SetupTabProps } from "./types";

export function TeamsTab({ bundle, reload }: SetupTabProps) {
  const { auction, teams } = bundle;
  const cur = auction.settings.currency;
  const [editing, setEditing] = useState<AuctionTeamDTO | "new" | null>(null);
  const [removing, setRemoving] = useState<AuctionTeamDTO | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const library = useApi<{ items: TeamDTO[] }>(pickOpen ? "/api/teams" : null);
  const usedSources = new Set(teams.map((t) => t.sourceTeamId).filter(Boolean));
  const locked = auction.status === "completed";

  async function save(v: TeamFormValues, saveToLibrary: boolean) {
    if (editing && editing !== "new") await api(`/api/auctions/${auction.id}/teams/${editing.id}`, { method: "PUT", body: v });
    else await api(`/api/auctions/${auction.id}/teams`, { body: { ...v, saveToLibrary } });
    toast.success("Team saved");
    await reload();
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {teams.length} team{teams.length === 1 ? "" : "s"} · default budget {formatMoney(auction.settings.totalBudget, cur)} · max squad {auction.settings.maxSquadSize}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={locked}
            onClick={() => {
              setPicked(new Set());
              setPickOpen(true);
            }}
          >
            <Library /> Add from library
          </Button>
          <Button variant="accent" disabled={locked} onClick={() => setEditing("new")}>
            <Plus /> New team
          </Button>
        </div>
      </div>

      {teams.length === 0 ? (
        <EmptyState icon={<Users />} title="No teams yet" description="Add at least two teams before starting the auction." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {teams.map((t) => {
            const pct = t.budget ? Math.min(100, (t.spent / t.budget) * 100) : 0;
            return (
              <Card key={t.id} className="overflow-hidden">
                <div className="h-1.5" style={{ background: t.color }} />
                <div className="p-4">
                  <div className="flex items-start gap-3">
                    <Avatar src={t.logoUrl} name={t.name} color={t.color} className="size-12" rounded="lg" />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-display text-xl font-extrabold uppercase">{t.name}</h3>
                      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Crown className="size-3.5 text-accent" /> {t.captainName || "No captain"}
                      </p>
                    </div>
                    <Button size="icon-sm" variant="ghost" aria-label="Edit team" onClick={() => setEditing(t)}>
                      <Pencil />
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label="Remove team" disabled={locked} onClick={() => setRemoving(t)}>
                      <Trash2 />
                    </Button>
                  </div>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="font-semibold uppercase text-muted-foreground">Budget</p>
                      <p className="font-bold tabular">{formatMoney(t.budget, cur)}</p>
                    </div>
                    <div>
                      <p className="font-semibold uppercase text-muted-foreground">Spent</p>
                      <p className="font-bold tabular">{formatMoney(t.spent, cur)}</p>
                    </div>
                    <div>
                      <p className="font-semibold uppercase text-muted-foreground">Left</p>
                      <p className="font-bold tabular text-success">{formatMoney(t.remaining, cur)}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Squad {t.squadSize}/{t.maxSquadSize ?? auction.settings.maxSquadSize}
                    {t.categoryBudgets.length > 0 && <> · custom caps: {t.categoryBudgets.map((c) => c.category).join(", ")}</>}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <TeamFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === "new" ? "New auction team" : `Edit ${editing?.name ?? ""}`}
        categories={auction.categories.map((c) => c.name)}
        squadRequired={false}
        squadHint={`Blank = auction default (${auction.settings.maxSquadSize})`}
        showSaveToLibrary={editing === "new"}
        initial={editing && editing !== "new" ? editing : { budget: auction.settings.totalBudget, maxSquadSize: null }}
        onSubmit={save}
      />

      <Dialog open={pickOpen} onOpenChange={setPickOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Add teams from library</DialogTitle>
            <DialogDescription>Teams are copied with the auction budget ({formatMoney(auction.settings.totalBudget, cur)}).</DialogDescription>
          </DialogHeader>
          <LibraryPicker
            items={(library.data?.items ?? []).map((t) => ({
              id: t.id,
              name: t.name,
              subtitle: usedSources.has(t.id) ? "Already in this auction" : t.captainName ? `Captain: ${t.captainName}` : undefined,
              imageUrl: t.logoUrl,
              color: t.color,
              disabled: usedSources.has(t.id),
            }))}
            selected={picked}
            onChange={setPicked}
            emptyText={library.loading ? "Loading…" : "Your team library is empty."}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPickOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!picked.size}
              loading={adding}
              onClick={async () => {
                setAdding(true);
                try {
                  const res = await api<{ added: number }>(`/api/auctions/${auction.id}/teams/library`, { body: { ids: [...picked] } });
                  toast.success(`${res.added} team(s) added`);
                  setPickOpen(false);
                  await reload();
                } catch (err) {
                  toast.error(errorMessage(err));
                } finally {
                  setAdding(false);
                }
              }}
            >
              Add {picked.size || ""} teams
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name} from this auction?`}
        description="Only teams without players can be removed. Your team library is not affected."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          try {
            await api(`/api/auctions/${auction.id}/teams/${removing!.id}`, { method: "DELETE" });
            toast.success("Team removed");
            await reload();
          } catch (err) {
            toast.error(errorMessage(err));
          }
        }}
      />
    </>
  );
}
