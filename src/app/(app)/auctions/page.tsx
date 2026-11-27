"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, ArchiveRestore, BarChart3, Copy, Gavel, LayoutGrid, MoreVertical, Pencil, Plus, Radio, Settings2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/app-shell";
import { RenameAuctionDialog, ReuseAuctionDialog } from "@/components/auctions/auction-dialogs";
import { AuctionStatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Card, EmptyState, ErrorState, Skeleton, Tabs, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api-client";
import type { AuctionListItemDTO } from "@/lib/dto";
import { formatDate } from "@/lib/utils";

const TABS = [
  { id: "all", label: "All" },
  { id: "draft", label: "Drafts" },
  { id: "live", label: "Ongoing" },
  { id: "completed", label: "Completed" },
  { id: "archived", label: "Archived" },
] as const;

function filterFor(tab: string, a: AuctionListItemDTO) {
  if (tab === "archived") return a.archived;
  if (a.archived) return false;
  if (tab === "live") return a.status === "live" || a.status === "paused";
  if (tab === "all") return true;
  return a.status === tab;
}

function AuctionsInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const tab = sp.get("tab") ?? "all";
  const { data, error, loading, refetch } = useApi<{ items: AuctionListItemDTO[] }>("/api/auctions");
  const [reuse, setReuse] = useState<AuctionListItemDTO | null>(null);
  const [rename, setRename] = useState<AuctionListItemDTO | null>(null);
  const [del, setDel] = useState<AuctionListItemDTO | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const all = data?.items ?? [];
  const items = all.filter((a) => filterFor(tab, a));

  async function setArchived(a: AuctionListItemDTO, archived: boolean) {
    try {
      await api(`/api/auctions/${a.id}`, { method: "PATCH", body: { archived } });
      toast.success(archived ? "Archived" : "Restored");
      await refetch();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Auctions"
        title="Your auctions"
        description="Drafts, live auctions and completed history. Reuse any auction to start the next season."
        actions={
          <Button asChild variant="accent">
            <Link href="/auctions/new">
              <Plus /> New auction
            </Link>
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(v) => router.replace(`/auctions?tab=${v}`)}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {t.label}
              <span className="rounded bg-background/60 px-1.5 text-xs tabular">{all.filter((a) => filterFor(t.id, a)).length}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="mt-5">
        {error ? (
          <ErrorState message={error} onRetry={() => refetch(false)} />
        ) : loading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-40" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Gavel />}
            title={tab === "all" ? "No auctions yet" : "Nothing here"}
            description={tab === "all" ? "Create an auction, add teams and players, then go live." : "Auctions with this status will appear here."}
            action={
              tab === "all" && (
                <Button asChild variant="accent" size="sm">
                  <Link href="/auctions/new">Create auction</Link>
                </Button>
              )
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map((a) => (
              <Card key={a.id} className="group flex flex-col p-5 transition hover:border-accent/50">
                <div className="flex items-start gap-3">
                  <Link href={`/auctions/${a.id}`} className="min-w-0 flex-1">
                    <div className="mb-2 flex items-center gap-2">
                      <AuctionStatusBadge status={a.status} archived={a.archived} />
                      {a.date && <span className="text-xs text-muted-foreground">{formatDate(a.date)}</span>}
                    </div>
                    <h3 className="line-clamp-2 font-display text-2xl font-extrabold uppercase leading-tight group-hover:text-accent">{a.name}</h3>
                    {a.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{a.description}</p>}
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label="Auction actions">
                        <MoreVertical />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem asChild>
                        <Link href={`/auctions/${a.id}`}>
                          <Settings2 /> Setup
                        </Link>
                      </DropdownMenuItem>
                      {a.status !== "draft" && (
                        <DropdownMenuItem asChild>
                          <Link href={`/auctions/${a.id}/control`}>
                            <Radio /> Control room
                          </Link>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem asChild>
                        <Link href={`/auctions/${a.id}/squads`}>
                          <LayoutGrid /> Squads
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href={`/auctions/${a.id}/summary`}>
                          <BarChart3 /> Summary & reports
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => setRename(a)}>
                        <Pencil /> Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setReuse(a)}>
                        <Copy /> Reuse / duplicate
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setArchived(a, !a.archived)}>
                        {a.archived ? (
                          <>
                            <ArchiveRestore /> Unarchive
                          </>
                        ) : (
                          <>
                            <Archive /> Archive
                          </>
                        )}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem destructive onSelect={() => setDel(a)}>
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="mt-auto grid grid-cols-3 gap-2 pt-5 text-center">
                  {[
                    ["Teams", a.teamCount],
                    ["Players", a.playerCount],
                    ["Sold", a.soldCount],
                  ].map(([label, n]) => (
                    <div key={label} className="rounded-lg bg-muted py-2">
                      <div className="font-display text-xl font-bold tabular">{n}</div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
                    </div>
                  ))}
                </div>
                {a.sourceAuctionId && <p className="mt-3 text-xs text-muted-foreground">Reused from a previous auction</p>}
              </Card>
            ))}
          </div>
        )}
      </div>

      <ReuseAuctionDialog auction={reuse} open={!!reuse} onOpenChange={(o) => !o && setReuse(null)} />
      <RenameAuctionDialog auction={rename} open={!!rename} onOpenChange={(o) => !o && setRename(null)} onDone={() => refetch()} />
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => {
          if (!o) {
            setDel(null);
            setConfirmText("");
          }
        }}
        title={`Delete "${del?.name}"?`}
        description="This permanently deletes the auction, its squads, bids and activity log. Your player and team library is not affected."
        confirmLabel="Delete forever"
        destructive
        onConfirm={async () => {
          if (confirmText.trim().toLowerCase() !== "delete") {
            toast.error('Type "delete" to confirm');
            throw new Error("not confirmed");
          }
          try {
            await api(`/api/auctions/${del!.id}`, { method: "DELETE" });
            toast.success("Auction deleted");
            setConfirmText("");
            await refetch();
          } catch (err) {
            toast.error(errorMessage(err));
            throw err;
          }
        }}
      >
        <Input placeholder='Type "delete" to confirm' value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
      </ConfirmDialog>
    </>
  );
}

export default function AuctionsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <AuctionsInner />
    </Suspense>
  );
}
