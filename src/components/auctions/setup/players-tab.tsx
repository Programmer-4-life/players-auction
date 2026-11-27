"use client";

import { useState } from "react";
import { Library, Pencil, Plus, Search, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { LibraryPicker } from "@/components/auctions/library-picker";
import { Avatar } from "@/components/common/avatar";
import { CategoryPill, PlayerStatusBadge } from "@/components/common/status-badge";
import { PlayerFormDialog, type PlayerFormValues } from "@/components/players/player-form-dialog";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, EmptyState, Table, TBody, TD, TH, THead, TR } from "@/components/ui/primitives";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api-client";
import type { AuctionPlayerDTO, Paginated, PlayerDTO } from "@/lib/dto";
import { formatMoney } from "@/lib/utils";
import type { SetupTabProps } from "./types";

export function PlayersTab({ bundle, reload }: SetupTabProps) {
  const { auction, players, teams } = bundle;
  const cur = auction.settings.currency;
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [editing, setEditing] = useState<AuctionPlayerDTO | "new" | null>(null);
  const [removing, setRemoving] = useState<AuctionPlayerDTO | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const library = useApi<Paginated<PlayerDTO>>(pickOpen ? "/api/players?pageSize=2000&sort=name" : null);
  const inAuction = new Set(players.map((p) => p.sourcePlayerId).filter(Boolean));
  const teamName = (id: string | null) => teams.find((t) => t.id === id)?.name ?? "—";
  const colorOf = (n: string) => auction.categories.find((c) => c.name === n)?.color;
  const locked = auction.status === "completed";

  const visible = players.filter(
    (p) => (!q || p.name.toLowerCase().includes(q.toLowerCase())) && (!status || p.status === status) && (!category || p.category === category),
  );

  async function save(v: PlayerFormValues, saveToLibrary: boolean) {
    if (editing && editing !== "new") await api(`/api/auctions/${auction.id}/players/${editing.id}`, { method: "PUT", body: v });
    else await api(`/api/auctions/${auction.id}/players`, { body: { ...v, saveToLibrary } });
    toast.success("Player saved");
    await reload();
  }

  return (
    <>
      <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search auction players…" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <NativeSelect className="lg:w-40" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="">All statuses</option>
          <option value="available">Available</option>
          <option value="sold">Sold / retained</option>
          <option value="unsold">Unsold</option>
        </NativeSelect>
        <NativeSelect className="lg:w-40" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category filter">
          <option value="">All categories</option>
          {auction.categories.map((c) => (
            <option key={c.name}>{c.name}</option>
          ))}
        </NativeSelect>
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
          <Plus /> New player
        </Button>
      </div>

      {players.length === 0 ? (
        <EmptyState icon={<UserRound />} title="No players in this auction" description="Add players from your library or create new ones." />
      ) : (
        <Card>
          <Table>
            <THead>
              <TR>
                <TH>Player</TH>
                <TH>Category</TH>
                <TH className="text-right">Base</TH>
                <TH>Status</TH>
                <TH className="hidden md:table-cell">Team</TH>
                <TH className="text-right">Price</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {visible.map((p) => (
                <TR key={p.id}>
                  <TD>
                    <div className="flex items-center gap-3">
                      <Avatar src={p.imageUrl} name={p.name} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{p.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.role} · {p.bowlingStyle}
                        </p>
                      </div>
                    </div>
                  </TD>
                  <TD>
                    <CategoryPill name={p.category} color={colorOf(p.category)} />
                  </TD>
                  <TD className="text-right tabular">{formatMoney(p.basePrice, cur)}</TD>
                  <TD>
                    <div className="flex items-center gap-1">
                      <PlayerStatusBadge status={p.status} />
                      {p.acquisition === "retained" && <span className="text-xs font-semibold text-accent">Retained</span>}
                    </div>
                  </TD>
                  <TD className="hidden md:table-cell">{p.status === "sold" ? teamName(p.teamId) : "—"}</TD>
                  <TD className="text-right font-semibold tabular">{p.price !== null ? formatMoney(p.price, cur) : "—"}</TD>
                  <TD className="text-right whitespace-nowrap">
                    <Button size="icon-sm" variant="ghost" aria-label="Edit" disabled={p.status === "live"} onClick={() => setEditing(p)}>
                      <Pencil />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Remove"
                      disabled={p.status === "live" || p.status === "sold" || locked}
                      title={p.status === "sold" ? "Move back to pool on the Squads page first" : undefined}
                      onClick={() => setRemoving(p)}
                    >
                      <Trash2 />
                    </Button>
                  </TD>
                </TR>
              ))}
              {visible.length === 0 && (
                <TR>
                  <TD colSpan={7} className="py-8 text-center text-muted-foreground">
                    No players match the filters
                  </TD>
                </TR>
              )}
            </TBody>
          </Table>
        </Card>
      )}

      <PlayerFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === "new" ? "New auction player" : "Edit auction player"}
        categories={auction.categories.map((c) => ({ name: c.name, basePrice: c.basePrice }))}
        initial={editing && editing !== "new" ? editing : undefined}
        showSaveToLibrary={editing === "new"}
        onSubmit={save}
      />

      <Dialog open={pickOpen} onOpenChange={setPickOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Add players from library</DialogTitle>
            <DialogDescription>Players already in this auction are skipped. Base price follows the auction&apos;s category settings.</DialogDescription>
          </DialogHeader>
          <LibraryPicker
            items={(library.data?.items ?? []).map((p) => ({
              id: p.id,
              name: p.name,
              subtitle: inAuction.has(p.id) ? "Already in this auction" : `${p.role} · ${p.category}`,
              group: p.category,
              imageUrl: p.imageUrl,
              disabled: inAuction.has(p.id),
            }))}
            selected={picked}
            onChange={setPicked}
            emptyText={library.loading ? "Loading…" : "Your player library is empty."}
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
                  const res = await api<{ added: number; addedCategories: string[] }>(`/api/auctions/${auction.id}/players/library`, { body: { ids: [...picked] } });
                  toast.success(`${res.added} player(s) added${res.addedCategories.length ? ` · new categories: ${res.addedCategories.join(", ")}` : ""}`);
                  setPickOpen(false);
                  await reload();
                } catch (err) {
                  toast.error(errorMessage(err));
                } finally {
                  setAdding(false);
                }
              }}
            >
              Add {picked.size || ""} players
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name} from this auction?`}
        description="The player stays in your library."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          try {
            await api(`/api/auctions/${auction.id}/players/${removing!.id}`, { method: "DELETE" });
            toast.success("Player removed");
            await reload();
          } catch (err) {
            toast.error(errorMessage(err));
          }
        }}
      />
    </>
  );
}
