"use client";

import { Crown, Gavel } from "lucide-react";
import type { LiveSnapshot, LiveTeam } from "@/lib/auction/snapshot";
import { cn, formatMoney, initials } from "@/lib/utils";
import { TimerRing } from "./timer-ring";

export function CategoryTag({ name, color, large }: { name: string; color?: string; large?: boolean }) {
  return (
    <span
      className={cn("inline-flex items-center gap-2 rounded-full border font-bold uppercase tracking-[0.18em]", large ? "px-4 py-1.5 text-sm" : "px-2.5 py-0.5 text-[11px]")}
      style={{ borderColor: `${color ?? "#94a3b8"}88`, color: color ?? "#e2e8f0", background: `${color ?? "#94a3b8"}1f` }}
    >
      <span className="size-2 rounded-full" style={{ background: color ?? "#94a3b8" }} />
      {name}
    </span>
  );
}

function PlayerPhoto({ src, name, color, className }: { src: string | null; name: string; color?: string; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} className={cn("object-cover", className)} />;
  }
  return (
    <div className={cn("grid place-items-center font-display font-extrabold text-white/90", className)} style={{ background: `radial-gradient(circle at 30% 20%, ${color ?? "#475569"}, #0b1220 75%)` }}>
      <span style={{ fontSize: "clamp(2.5rem, 6vw, 5rem)" }}>{initials(name)}</span>
    </div>
  );
}

/** Center-stage card: the player on the block, current bid, bidder and countdown. */
export function PlayerSpotlight({
  snapshot,
  remainingMs,
  compact = false,
}: {
  snapshot: LiveSnapshot;
  remainingMs: number | null;
  compact?: boolean;
}) {
  const p = snapshot.currentPlayer;
  const cur = snapshot.currency;
  const teamById = (id: string | null): LiveTeam | undefined => snapshot.teams.find((t) => t.id === id);
  const leader = teamById(snapshot.live.currentBidderTeamId);
  const previous = teamById(snapshot.live.previousBidderTeamId);
  const catColor = snapshot.categories.find((c) => c.name === p?.category)?.color;
  const phase = snapshot.live.phase;

  if (!p) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-3xl border border-arena-line bg-arena-panel/60 p-10 text-center">
        <Gavel className="size-14 text-gold/70" />
        <p className="mt-5 font-display text-4xl font-extrabold uppercase tracking-wide text-white">
          {snapshot.status === "completed" ? "Auction complete" : snapshot.status === "draft" ? "Starting soon" : "Next player coming up"}
        </p>
        <p className="mt-2 text-white/50">
          {snapshot.counts.sold} sold · {snapshot.counts.unsold} unsold · {snapshot.counts.available} remaining
        </p>
      </div>
    );
  }

  const statusLabel = phase === "sold" ? "Sold" : phase === "unsold" ? "Unsold" : "Available";
  const bid = snapshot.live.currentBid;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-arena-line bg-arena-panel">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: catColor ?? "#f5b301" }} />
      <div className={cn("grid gap-6 p-6", compact ? "grid-cols-1" : "md:grid-cols-[minmax(200px,0.9fr)_1.4fr] xl:p-8")}>
        <div className="relative">
          <PlayerPhoto src={p.imageUrl} name={p.name} color={catColor} className={cn("w-full rounded-2xl border border-white/10", compact ? "aspect-[4/3]" : "aspect-[4/5]")} />
          <div className="absolute left-3 top-3">
            <CategoryTag name={p.category} color={catColor} />
          </div>
          <span
            className={cn(
              "absolute bottom-3 left-3 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-widest",
              phase === "sold" ? "bg-emerald-500 text-black" : phase === "unsold" ? "bg-red-600 text-white" : "bg-black/60 text-white",
            )}
          >
            {statusLabel}
          </span>
        </div>

        <div className="flex min-w-0 flex-col">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold">On the block</p>
          <h2 className={cn("mt-1 font-display font-extrabold uppercase leading-[0.9] text-white", compact ? "text-4xl" : "text-5xl xl:text-7xl")}>{p.name}</h2>
          <div className="mt-3 flex flex-wrap gap-2 text-sm font-semibold text-white/70">
            <span className="rounded-md bg-white/5 px-2.5 py-1">{p.role}</span>
            {p.bowlingStyle !== "N/A" && <span className="rounded-md bg-white/5 px-2.5 py-1">{p.bowlingStyle} bowler</span>}
            {p.battingStyle && <span className="rounded-md bg-white/5 px-2.5 py-1">{p.battingStyle} bat</span>}
          </div>

          <div className="mt-6 flex items-center gap-6">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-white/40">{bid === null ? "Opening at" : phase === "sold" ? "Sold for" : "Current bid"}</p>
              <p key={bid ?? "base"} className={cn("animate-bid-pop font-display font-extrabold leading-none text-gold tabular", compact ? "text-5xl" : "text-6xl xl:text-8xl")}>
                {formatMoney(bid ?? p.basePrice, cur)}
              </p>
              <p className="mt-2 text-sm text-white/50">Base price {formatMoney(p.basePrice, cur)}</p>
            </div>
            {phase === "bidding" && <TimerRing remainingMs={remainingMs} totalSeconds={snapshot.timerSeconds} size={compact ? 104 : 140} paused={snapshot.status === "paused"} />}
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className={cn("rounded-2xl border p-4", leader ? "animate-glow border-gold/60 bg-gold/10" : "border-white/10 bg-white/[0.03]")}>
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.25em] text-white/50">
                <Crown className="size-3.5 text-gold" /> Highest bidder
              </p>
              {leader ? (
                <p className="mt-1 flex items-center gap-2 truncate font-display text-2xl font-extrabold uppercase text-white xl:text-3xl">
                  <span className="size-3 shrink-0 rounded-full" style={{ background: leader.color }} />
                  {leader.name}
                </p>
              ) : (
                <p className="mt-1 font-display text-2xl font-bold uppercase text-white/30">No bids yet</p>
              )}
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-white/50">Previous bidder</p>
              <p className="mt-1 truncate font-display text-2xl font-bold uppercase text-white/70">{previous?.name ?? "—"}</p>
            </div>
          </div>
          {!compact && p.notes && <p className="mt-4 line-clamp-2 text-sm text-white/50">{p.notes}</p>}
        </div>
      </div>
    </div>
  );
}
