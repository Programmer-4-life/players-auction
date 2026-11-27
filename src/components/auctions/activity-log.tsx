"use client";

import { ArrowLeftRight, Ban, Gavel, History, PauseCircle, PlayCircle, RotateCcw, Settings2, Trophy, UserPlus, Wallet } from "lucide-react";
import { ErrorState, Skeleton } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/use-api";
import type { AuctionLogDTO } from "@/lib/dto";
import { downloadCsv } from "@/lib/spreadsheet";
import { formatDate } from "@/lib/utils";

const ICONS: Record<string, typeof Gavel> = {
  bid: Gavel,
  player_sold: Trophy,
  player_unsold: Ban,
  bid_undone: RotateCcw,
  result_undone: RotateCcw,
  player_moved: ArrowLeftRight,
  player_retained: ArrowLeftRight,
  budget_changed: Wallet,
  auction_paused: PauseCircle,
  auction_resumed: PlayCircle,
  auction_started: PlayCircle,
  settings_changed: Settings2,
  player_added: UserPlus,
};

const TONE: Record<string, string> = {
  player_sold: "text-emerald-600 dark:text-emerald-400",
  player_unsold: "text-red-600 dark:text-red-400",
  bid_undone: "text-amber-600",
  result_undone: "text-amber-600",
};

/** Full, exportable audit trail of an auction: bids, sales, moves, budget changes and undo actions. */
export function ActivityLog({ auctionId, auctionName }: { auctionId: string; auctionName: string }) {
  const { data, error, loading, refetch } = useApi<{ items: AuctionLogDTO[] }>(`/api/auctions/${auctionId}/logs?limit=2000`);
  const items = data?.items ?? [];
  if (error) return <ErrorState message={error} onRetry={() => refetch(false)} />;
  if (loading) return <Skeleton className="h-64" />;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{items.length} events</p>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => refetch()}>
            Refresh
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!items.length}
            onClick={() =>
              downloadCsv(
                items.map((l) => ({ time: l.createdAt, type: l.type, message: l.message, actor: l.actor })),
                `${auctionName.replace(/[^\w]+/g, "-")}-activity.csv`,
              )
            }
          >
            Export CSV
          </Button>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No activity yet.</p>
      ) : (
        <ol className="relative space-y-0 border-l pl-6">
          {items.map((l) => {
            const Icon = ICONS[l.type] ?? History;
            return (
              <li key={l.id} className="relative py-2">
                <span className="absolute -left-[33px] top-2.5 grid size-5 place-items-center rounded-full border bg-card">
                  <Icon className={`size-3 ${TONE[l.type] ?? "text-muted-foreground"}`} />
                </span>
                <p className={`text-sm font-medium ${TONE[l.type] ?? ""}`}>{l.message}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(l.createdAt, true)} · {l.actor}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
