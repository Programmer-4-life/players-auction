"use client";

import { Ban, Gavel, History, RotateCcw, Trophy } from "lucide-react";
import type { LiveSnapshot } from "@/lib/auction/snapshot";
import { cn, formatMoney, formatTime } from "@/lib/utils";

/** Right column: bid history for the current lot + recent auction events. */
export function ActivityFeed({ snapshot, className }: { snapshot: LiveSnapshot; className?: string }) {
  const team = (id: string) => snapshot.teams.find((t) => t.id === id);
  const cur = snapshot.currency;
  const events = snapshot.activity.filter((a) => a.type !== "bid");

  return (
    <div className={cn("flex min-h-0 flex-col gap-4", className)}>
      <section className="flex min-h-0 flex-col rounded-2xl border border-arena-line bg-arena-panel">
        <header className="flex items-center justify-between border-b border-arena-line px-4 py-3">
          <h3 className="flex items-center gap-2 font-display text-lg font-extrabold uppercase tracking-wide text-white">
            <Gavel className="size-4 text-gold" /> Bids
          </h3>
          <span className="text-xs font-semibold text-white/40">{snapshot.live.bidCount} on this player</span>
        </header>
        <ol className="max-h-[38vh] min-h-24 overflow-y-auto p-2">
          {snapshot.bids.length === 0 && <li className="px-2 py-6 text-center text-sm text-white/35">Waiting for the first bid…</li>}
          {snapshot.bids.map((b, i) => {
            const t = team(b.teamId);
            return (
              <li
                key={b.id}
                className={cn("flex items-center gap-3 rounded-lg px-2.5 py-2", i === 0 ? "animate-bid-pop bg-gold/10" : "opacity-70")}
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: t?.color ?? "#64748b" }} />
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate text-sm font-bold", i === 0 ? "text-white" : "text-white/80")}>{t?.name ?? "Team"}</p>
                  <p className="text-[11px] text-white/40">
                    {formatTime(b.at)}
                    {b.placedBy === "organizer" ? " · via organizer" : ""}
                  </p>
                </div>
                <span className={cn("font-display text-lg font-extrabold tabular", i === 0 ? "text-gold" : "text-white/70")}>{formatMoney(b.amount, cur)}</span>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-arena-line bg-arena-panel">
        <header className="flex items-center gap-2 border-b border-arena-line px-4 py-3">
          <History className="size-4 text-gold" />
          <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-white">Auction feed</h3>
        </header>
        <ol className="min-h-24 flex-1 overflow-y-auto p-2">
          {events.length === 0 && <li className="px-2 py-6 text-center text-sm text-white/35">Nothing yet</li>}
          {events.map((e) => {
            const Icon = e.type === "player_sold" ? Trophy : e.type === "player_unsold" ? Ban : e.type.includes("undone") ? RotateCcw : History;
            return (
              <li key={e.id} className="flex gap-2.5 rounded-lg px-2.5 py-2">
                <Icon
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    e.type === "player_sold" ? "text-emerald-400" : e.type === "player_unsold" ? "text-red-400" : "text-white/40",
                  )}
                />
                <div className="min-w-0">
                  <p className={cn("text-sm", e.type === "player_sold" ? "font-bold text-white" : "text-white/75")}>{e.message}</p>
                  <p className="text-[11px] text-white/35">{formatTime(e.at)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
