"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  Flag,
  Gavel,
  Keyboard,
  MonitorPlay,
  Pause,
  Play,
  RotateCcw,
  Search,
  Shuffle,
  TimerReset,
  Undo2,
  UserMinus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useApi } from "@/hooks/use-api";
import { useBidAction, useCountdown, useLiveAuction } from "@/hooks/use-live-auction";
import { api, ApiError, errorMessage } from "@/lib/api-client";
import type { LiveTeam } from "@/lib/auction/snapshot";
import type { AuctionPlayerDTO } from "@/lib/dto";
import { cn, formatMoney } from "@/lib/utils";
import { ActivityFeed } from "./activity-feed";
import { LiveLoading } from "./display-screen";
import { CategoryTag, PlayerSpotlight } from "./player-spotlight";
import { ConnectionPill, ResultOverlay } from "./result-overlay";
import { TeamsBoard } from "./teams-board";

type Action = "start" | "pause" | "resume" | "complete" | "reopen" | "sell" | "unsold" | "withdraw" | "undo-bid" | "undo-result" | "reset-timer";

export function ControlRoom({ auctionId }: { auctionId: string }) {
  const { snapshot, connection, clockOffset, error, refresh } = useLiveAuction(auctionId);
  const remaining = useCountdown(snapshot, clockOffset);
  const { bid, pending: bidPending } = useBidAction(auctionId, refresh);
  const [busy, setBusy] = useState<string | null>(null);
  const [category, setCategory] = useState("");
  const [includeUnsold, setIncludeUnsold] = useState(false);
  const [queueTab, setQueueTab] = useState<"queue" | "feed">("queue");
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState<"complete" | "undo-result" | null>(null);
  const players = useApi<{ items: AuctionPlayerDTO[] }>(`/api/auctions/${auctionId}/players`);
  const countsKey = snapshot ? `${snapshot.counts.available}-${snapshot.counts.sold}-${snapshot.counts.unsold}-${snapshot.live.phase}` : "";

  // Keep the queue in sync with sales/unsold/presentations.
  useEffect(() => {
    if (countsKey) void players.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countsKey]);

  const run = useCallback(
    async (label: string, fn: () => Promise<unknown>, success?: string) => {
      setBusy(label);
      try {
        await fn();
        if (success) toast.success(success);
      } catch (err) {
        if (err instanceof ApiError && err.code === "STALE") toast.warning("State changed just now — refreshed. Check and try again.");
        else toast.error(errorMessage(err));
      } finally {
        await refresh();
        setBusy(null);
      }
    },
    [refresh],
  );

  const control = useCallback(
    (action: Action, success?: string) =>
      run(action, () => api(`/api/live/${auctionId}/control`, { body: { action, expectedVersion: snapshot?.live.version } }), success),
    [auctionId, run, snapshot?.live.version],
  );

  const present = useCallback(
    (auctionPlayerId?: string) =>
      run("present", () =>
        api(`/api/live/${auctionId}/present`, {
          body: { auctionPlayerId, category: category || undefined, includeUnsold, expectedVersion: snapshot?.live.version },
        }),
      ),
    [auctionId, category, includeUnsold, run, snapshot?.live.version],
  );

  const phase = snapshot?.live.phase;
  const status = snapshot?.status;
  const isBidding = phase === "bidding";
  const canPresent = status === "live" && !isBidding;

  // Keyboard shortcuts for fast operation during a live room.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (busy || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const k = e.key.toLowerCase();
      if (k === "n" && canPresent) void present();
      else if (k === "s" && isBidding && snapshot?.live.currentBidderTeamId) void control("sell");
      else if (k === "u" && isBidding) void control("unsold");
      else if (k === "z" && isBidding) void control("undo-bid", "Last bid undone");
      else if (k === "r" && isBidding) void control("reset-timer");
      else if (k === "p" && status === "live") void control("pause");
      else if (k === "p" && status === "paused") void control("resume");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, canPresent, control, isBidding, present, snapshot?.live.currentBidderTeamId, status]);

  const queue = useMemo(() => {
    const items = players.data?.items ?? [];
    const match = (p: AuctionPlayerDTO) => (!q || p.name.toLowerCase().includes(q.toLowerCase())) && (!category || p.category === category);
    return {
      available: items.filter((p) => p.status === "available" && match(p)),
      unsold: items.filter((p) => p.status === "unsold" && match(p)),
    };
  }, [players.data, q, category]);

  if (!snapshot) return <LiveLoading message={error ?? undefined} />;

  const cur = snapshot.currency;
  const leader = snapshot.teams.find((t) => t.id === snapshot.live.currentBidderTeamId);
  const nextMin = snapshot.live.nextMinimumBid;
  const colorOf = (n: string) => snapshot.categories.find((c) => c.name === n)?.color;

  const teamAction = (t: LiveTeam) => {
    if (!isBidding || nextMin === null) return null;
    const isLeader = t.id === snapshot.live.currentBidderTeamId;
    const cannot = t.maxBid !== null && t.maxBid < nextMin;
    return (
      <Button
        size="sm"
        className={cn("w-full font-bold", isLeader ? "bg-gold/20 text-gold hover:bg-gold/20" : "bg-white/10 text-white hover:bg-gold hover:text-black")}
        disabled={isLeader || cannot || bidPending || status !== "live"}
        onClick={() => bid(nextMin, t.id)}
        title={cannot ? `Max allowed ${formatMoney(t.maxBid, cur)}` : undefined}
      >
        <Gavel /> {isLeader ? "Leading" : cannot ? "Can't afford" : `Bid ${formatMoney(nextMin, cur)}`}
      </Button>
    );
  };

  return (
    <div className="arena-bg min-h-dvh text-white">
      <header className="flex flex-wrap items-center gap-3 border-b border-arena-line px-4 py-3 lg:px-6">
        <Link href={`/auctions/${auctionId}`} className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Back to setup">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-gold">Control room</p>
          <h1 className="truncate font-display text-xl font-extrabold uppercase tracking-wide">{snapshot.name}</h1>
        </div>
        <span
          className={cn(
            "rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider",
            status === "live" ? "bg-red-600" : status === "paused" ? "bg-amber-500 text-black" : status === "completed" ? "bg-emerald-600" : "bg-sky-600",
          )}
        >
          {status}
        </span>
        <ConnectionPill connection={connection} />
        <Button asChild size="sm" variant="ghost" className="text-white hover:bg-white/10">
          <a href={`/display/${snapshot.displayCode}`} target="_blank" rel="noreferrer">
            <MonitorPlay /> Projector
          </a>
        </Button>
        {status === "live" && (
          <Button size="sm" variant="secondary" loading={busy === "pause"} onClick={() => control("pause", "Paused")}>
            <Pause /> Pause
          </Button>
        )}
        {status === "paused" && (
          <Button size="sm" variant="accent" loading={busy === "resume"} onClick={() => control("resume", "Resumed")}>
            <Play /> Resume
          </Button>
        )}
        {(status === "live" || status === "paused") && (
          <Button size="sm" variant="destructive" onClick={() => setConfirm("complete")}>
            <Flag /> End auction
          </Button>
        )}
        {status === "draft" && (
          <Button size="sm" variant="accent" loading={busy === "start"} onClick={() => control("start", "Auction is live!")}>
            <Play /> Start auction
          </Button>
        )}
        {status === "completed" && (
          <>
            <Button asChild size="sm" variant="secondary">
              <Link href={`/auctions/${auctionId}/summary`}>View summary</Link>
            </Button>
            <Button size="sm" variant="outline" className="border-white/20 bg-transparent" loading={busy === "reopen"} onClick={() => control("reopen", "Reopened")}>
              <RotateCcw /> Reopen
            </Button>
          </>
        )}
      </header>

      <main className="grid gap-5 p-4 lg:grid-cols-[300px_1fr] xl:grid-cols-[300px_1fr_340px] lg:p-6">
        <aside className="order-2 lg:order-1 lg:max-h-[calc(100dvh-110px)] lg:overflow-y-auto">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.25em] text-white/40">Teams · bid on behalf</p>
          <TeamsBoard snapshot={snapshot} renderAction={teamAction} dense />
        </aside>

        <section className="order-1 space-y-4 lg:order-2">
          <PlayerSpotlight snapshot={snapshot} remainingMs={remaining} compact />

          {/* Lot controls */}
          <div className="rounded-2xl border border-arena-line bg-arena-panel p-4">
            {isBidding ? (
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                <Button
                  size="lg"
                  className="bg-emerald-500 text-black hover:bg-emerald-400 sm:col-span-2 xl:col-span-1"
                  disabled={!leader || status !== "live"}
                  loading={busy === "sell"}
                  onClick={() => control("sell")}
                >
                  <Gavel /> {leader ? `Sell to ${leader.name}` : "Sell (no bids)"}
                </Button>
                <Button size="lg" variant="destructive" loading={busy === "unsold"} onClick={() => control("unsold")}>
                  <Ban /> Mark unsold
                </Button>
                <Button size="lg" variant="secondary" disabled={!snapshot.live.bidCount} loading={busy === "undo-bid"} onClick={() => control("undo-bid", "Last bid undone")}>
                  <Undo2 /> Undo last bid
                </Button>
                <Button size="lg" variant="secondary" loading={busy === "reset-timer"} onClick={() => control("reset-timer")}>
                  <TimerReset /> Reset timer
                </Button>
                <Button size="lg" variant="ghost" className="text-white/70 hover:bg-white/10" loading={busy === "withdraw"} onClick={() => control("withdraw", "Player returned to the pool")}>
                  <UserMinus /> Withdraw player
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button size="xl" variant="accent" className="flex-1" disabled={!canPresent} loading={busy === "present"} onClick={() => present()}>
                  <Shuffle /> Next player{category ? ` (${category})` : ""}
                </Button>
                <select
                  className="h-14 rounded-xl border border-white/15 bg-white/5 px-3 text-sm font-semibold"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  aria-label="Category for next player"
                >
                  <option value="">Any category</option>
                  {snapshot.categories.map((c) => (
                    <option key={c.name}>{c.name}</option>
                  ))}
                </select>
                <label className="flex items-center gap-2 text-sm font-semibold text-white/70">
                  <input type="checkbox" className="accent-amber-500" checked={includeUnsold} onChange={(e) => setIncludeUnsold(e.target.checked)} />
                  Include unsold
                </label>
                <Button size="lg" variant="secondary" disabled={status === "draft"} onClick={() => setConfirm("undo-result")}>
                  <RotateCcw /> Undo last result
                </Button>
              </div>
            )}
            <p className="mt-3 flex items-center gap-1.5 text-xs text-white/35">
              <Keyboard className="size-3.5" /> N next · S sell · U unsold · Z undo bid · R reset timer · P pause/resume
            </p>
          </div>
        </section>

        <aside className="order-3 lg:col-span-2 xl:col-span-1 xl:max-h-[calc(100dvh-110px)]">
          <div className="mb-3 flex gap-1 rounded-lg bg-white/5 p-1">
            {(["queue", "feed"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setQueueTab(t)}
                className={cn("flex-1 rounded-md py-1.5 text-sm font-bold uppercase tracking-wide", queueTab === t ? "bg-white/10 text-white" : "text-white/50")}
              >
                {t === "queue" ? `Pool (${snapshot.counts.available})` : "Activity"}
              </button>
            ))}
          </div>
          {queueTab === "feed" ? (
            <ActivityFeed snapshot={snapshot} />
          ) : (
            <div className="flex max-h-[calc(100dvh-170px)] flex-col rounded-2xl border border-arena-line bg-arena-panel">
              <div className="relative border-b border-arena-line p-2">
                <Search className="pointer-events-none absolute left-5 top-1/2 size-4 -translate-y-1/2 text-white/40" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Find a player…"
                  className="h-9 w-full rounded-lg bg-white/5 pl-9 pr-3 text-sm outline-none placeholder:text-white/35 focus:bg-white/10"
                />
              </div>
              <div className="overflow-y-auto p-2">
                {[
                  { label: "Available", list: queue.available },
                  { label: "Unsold — re-auction", list: queue.unsold },
                ].map((section) =>
                  section.list.length === 0 ? null : (
                    <div key={section.label} className="mb-3">
                      <p className="px-2 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-white/40">{section.label}</p>
                      {section.list.map((p) => (
                        <div key={p.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{p.name}</p>
                            <div className="flex items-center gap-2 text-[11px] text-white/45">
                              <CategoryTag name={p.category} color={colorOf(p.category)} />
                              {p.role} · {formatMoney(p.basePrice, cur)}
                            </div>
                          </div>
                          <Button size="sm" variant="ghost" className="text-gold hover:bg-gold/10" disabled={!canPresent || busy !== null} onClick={() => present(p.id)}>
                            Up next
                          </Button>
                        </div>
                      ))}
                    </div>
                  ),
                )}
                {queue.available.length === 0 && queue.unsold.length === 0 && <p className="p-6 text-center text-sm text-white/40">The pool is empty.</p>}
              </div>
            </div>
          )}
        </aside>
      </main>

      <ResultOverlay snapshot={snapshot} durationMs={2500} />

      <ConfirmDialog
        open={confirm === "complete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="End the auction?"
        description={isBidding ? "The player on the block will return to the pool unsold. You can reopen the auction later." : "Captains can no longer bid. You can reopen it later."}
        confirmLabel="End auction"
        destructive
        onConfirm={() => control("complete", "Auction completed")}
      />
      <ConfirmDialog
        open={confirm === "undo-result"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Undo the last result?"
        description="The most recent sold/unsold player goes back to the pool and any money spent is refunded to the team."
        confirmLabel="Undo result"
        onConfirm={() => control("undo-result", "Result undone")}
      />
    </div>
  );
}
