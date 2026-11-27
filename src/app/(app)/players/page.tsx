"use client";

import { useMemo, useState } from "react";
import { Download, LayoutGrid, List, MoreHorizontal, Pencil, Plus, Search, Trash2, Upload, UserRound } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/app-shell";
import { Avatar } from "@/components/common/avatar";
import { CategoryPill } from "@/components/common/status-badge";
import { ImportPlayersDialog } from "@/components/players/import-players-dialog";
import { PlayerFormDialog, type PlayerFormValues } from "@/components/players/player-form-dialog";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Card, EmptyState, ErrorState, Skeleton, Table, TBody, TD, TH, THead, TR } from "@/components/ui/primitives";
import { useApi } from "@/hooks/use-api";
import { useDebounced } from "@/hooks/use-debounce";
import { api, errorMessage } from "@/lib/api-client";
import { BOWLING_STYLES, PLAYING_ROLES } from "@/lib/auction/types";
import type { CategoryDTO, Paginated, PlayerDTO } from "@/lib/dto";
import { downloadCsv, downloadXlsx } from "@/lib/spreadsheet";
import { cn, formatDate, formatMoney } from "@/lib/utils";

const PAGE_SIZE = 50;

export default function PlayersPage() {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [category, setCategory] = useState("");
  const [bowling, setBowling] = useState("");
  const [sort, setSort] = useState("-createdAt");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<"table" | "cards">("table");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<PlayerDTO | "new" | null>(null);
  const [deleting, setDeleting] = useState<string[] | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const debouncedQ = useDebounced(q);

  const query = useMemo(() => {
    const sp = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), sort });
    if (debouncedQ) sp.set("q", debouncedQ);
    if (role) sp.set("role", role);
    if (category) sp.set("category", category);
    if (bowling) sp.set("bowlingStyle", bowling);
    return sp.toString();
  }, [debouncedQ, role, category, bowling, sort, page]);

  const players = useApi<Paginated<PlayerDTO>>(`/api/players?${query}`);
  const cats = useApi<{ items: CategoryDTO[] }>("/api/categories");
  const categories = cats.data?.items ?? [];
  const colorOf = (name: string) => categories.find((c) => c.name === name)?.color;
  const items = players.data?.items ?? [];
  const total = players.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(debouncedQ || role || category || bowling);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function save(values: PlayerFormValues) {
    if (editing && editing !== "new") await api(`/api/players/${editing.id}`, { method: "PUT", body: values });
    else await api("/api/players", { body: values });
    toast.success(editing === "new" ? "Player added" : "Player updated");
    await players.refetch();
  }

  async function exportAll(kind: "csv" | "xlsx") {
    try {
      const { rows } = await api<{ rows: Record<string, string | number>[] }>("/api/players/export");
      if (!rows.length) return toast.info("No players to export");
      if (kind === "csv") await downloadCsv(rows, "players.csv");
      else await downloadXlsx([{ name: "Players", rows }], "players.xlsx");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const resetPage = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Players"
        description="Your master player pool — reusable across every auction."
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload /> Import
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <Download /> Export
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => exportAll("csv")}>CSV (.csv)</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => exportAll("xlsx")}>Excel (.xlsx)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="accent" onClick={() => setEditing("new")}>
              <Plus /> Add player
            </Button>
          </>
        }
      />

      <Card className="mb-4 p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search players by name…" className="pl-9" value={q} onChange={(e) => resetPage(setQ)(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex">
            <NativeSelect value={role} onChange={(e) => resetPage(setRole)(e.target.value)} className="lg:w-36" aria-label="Role filter">
              <option value="">All roles</option>
              {PLAYING_ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </NativeSelect>
            <NativeSelect value={category} onChange={(e) => resetPage(setCategory)(e.target.value)} className="lg:w-36" aria-label="Category filter">
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id}>{c.name}</option>
              ))}
            </NativeSelect>
            <NativeSelect value={bowling} onChange={(e) => resetPage(setBowling)(e.target.value)} className="lg:w-36" aria-label="Bowling filter">
              <option value="">All bowling</option>
              {BOWLING_STYLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </NativeSelect>
            <NativeSelect value={sort} onChange={(e) => resetPage(setSort)(e.target.value)} className="lg:w-40" aria-label="Sort">
              <option value="-createdAt">Newest first</option>
              <option value="name">Name A–Z</option>
              <option value="-basePrice">Price high–low</option>
              <option value="basePrice">Price low–high</option>
            </NativeSelect>
          </div>
          <div className="flex gap-1">
            <Button variant={view === "table" ? "secondary" : "ghost"} size="icon" onClick={() => setView("table")} aria-label="Table view">
              <List />
            </Button>
            <Button variant={view === "cards" ? "secondary" : "ghost"} size="icon" onClick={() => setView("cards")} aria-label="Card view">
              <LayoutGrid />
            </Button>
          </div>
        </div>
        {selected.size > 0 && (
          <div className="mt-3 flex items-center gap-3 rounded-md bg-muted px-3 py-2 text-sm">
            <b>{selected.size}</b> selected
            <Button size="sm" variant="destructive" onClick={() => setDeleting([...selected])}>
              <Trash2 /> Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        )}
      </Card>

      {players.error ? (
        <ErrorState message={players.error} onRetry={() => players.refetch(false)} />
      ) : players.loading && !players.data ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<UserRound />}
          title={filtered ? "No players match these filters" : "No players yet"}
          description={filtered ? "Try a different search or clear the filters." : "Add players one by one or import a spreadsheet."}
          action={
            !filtered && (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                  <Upload /> Import
                </Button>
                <Button variant="accent" size="sm" onClick={() => setEditing("new")}>
                  <Plus /> Add player
                </Button>
              </div>
            )
          }
        />
      ) : view === "table" ? (
        <Card className={cn(players.loading && "opacity-60")}>
          <Table>
            <THead>
              <TR>
                <TH className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    className="accent-amber-500"
                    checked={items.every((p) => selected.has(p.id))}
                    onChange={(e) => setSelected(e.target.checked ? new Set(items.map((p) => p.id)) : new Set())}
                  />
                </TH>
                <TH>Player</TH>
                <TH>Role</TH>
                <TH className="hidden md:table-cell">Bowling</TH>
                <TH>Category</TH>
                <TH className="text-right">Base price</TH>
                <TH className="hidden lg:table-cell">Added</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {items.map((p) => (
                <TR key={p.id} data-state={selected.has(p.id) ? "selected" : undefined}>
                  <TD>
                    <input type="checkbox" aria-label={`Select ${p.name}`} className="accent-amber-500" checked={selected.has(p.id)} onChange={() => toggle(p.id)} />
                  </TD>
                  <TD>
                    <div className="flex items-center gap-3">
                      <Avatar src={p.imageUrl} name={p.name} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{p.name}</p>
                        {p.battingStyle && <p className="text-xs text-muted-foreground">{p.battingStyle} bat</p>}
                      </div>
                    </div>
                  </TD>
                  <TD>{p.role}</TD>
                  <TD className="hidden md:table-cell">{p.bowlingStyle}</TD>
                  <TD>
                    <CategoryPill name={p.category} color={colorOf(p.category)} />
                  </TD>
                  <TD className="text-right font-semibold tabular">{formatMoney(p.basePrice)}</TD>
                  <TD className="hidden text-muted-foreground lg:table-cell">{formatDate(p.createdAt)}</TD>
                  <TD className="text-right">
                    <RowMenu onEdit={() => setEditing(p)} onDelete={() => setDeleting([p.id])} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((p) => (
            <Card key={p.id} className="relative overflow-hidden p-4">
              <div className="absolute inset-x-0 top-0 h-1" style={{ background: colorOf(p.category) ?? "#94a3b8" }} />
              <div className="flex items-start gap-3">
                <Avatar src={p.imageUrl} name={p.name} className="size-14" rounded="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-lg font-bold uppercase leading-tight">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.role} · {p.bowlingStyle}
                  </p>
                  <div className="mt-2">
                    <CategoryPill name={p.category} color={colorOf(p.category)} />
                  </div>
                </div>
                <RowMenu onEdit={() => setEditing(p)} onDelete={() => setDeleting([p.id])} />
              </div>
              <div className="mt-3 flex items-end justify-between border-t pt-3">
                <span className="text-xs font-semibold uppercase text-muted-foreground">Base</span>
                <span className="font-display text-xl font-bold tabular">{formatMoney(p.basePrice)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            {total} players · page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}

      <PlayerFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === "new" ? "Add player" : "Edit player"}
        categories={categories.map((c) => ({ name: c.name, basePrice: c.defaultBasePrice }))}
        initial={editing && editing !== "new" ? editing : undefined}
        onSubmit={save}
      />

      <ImportPlayersDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        categories={categories}
        onImported={() => {
          void players.refetch();
          void cats.refetch();
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.length === 1 ? "this player" : `${deleting?.length} players`}?`}
        description="They will be removed from your library. Past auctions keep their own records."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          try {
            await api("/api/players/bulk-delete", { body: { ids: deleting } });
            toast.success("Deleted");
            setSelected(new Set());
            await players.refetch();
          } catch (err) {
            toast.error(errorMessage(err));
          }
        }}
      />
    </>
  );
}

function RowMenu({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Actions">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={onDelete}>
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
