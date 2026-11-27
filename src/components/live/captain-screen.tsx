"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Crown, Gavel, LogOut, ScrollText, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useBidAction, useCountdown, useLiveAuction } from "@/hooks/use-live-auction";
import { api } from "@/lib/api-client";
import { incrementFor } from "@/lib/auction/rules";
import { cn, formatMoney } from "@/lib/utils";
import { LiveLoading } from "./display-screen";
import { CategoryTag } from "./player-spotlight";
import { ConnectionPill, ResultOverlay } from "./result-overlay";
import { TimerRing } from "./timer-ring";

/** Mobile-first bidding screen for a team captain (PIN session). */
export function CaptainScreen({ auctionId, teamId }: { auctionId: string; teamId: string }) {
  const router = useRouter();
  const { snapshot, connection, clockOffset, error, refresh } = useLiveAuction(auctionId);
  const remaining = useCountdown(snapshot, clockOffset);
  const { bid, pending } = useBidAction(auctionId, refresh);
  const [custom, setCustom] = useState("");
  const [showSquad, setShowSquad] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const wasLeading = useRef(false);

  const me = snapshot?.teams.find((t) => t.id === teamId);
  const leading = Boolean(snapshot && snapshot.live.phase === "bidding" && snapshot.live.currentBidderTeamId === teamId);

  // Buzz when outbid.
  useEffect(() => {
    if (wasLeading.current && !leading && snapshot?.live.phase === "bidding") {
      navigator.vibrate?.([80, 40, 80]);
      toast.warning("You've been outbid!");
    }
    wasLeading.current = leading;
  }, [leading, snapshot?.live.phase]);

  if (!snapshot) return <LiveLoading message={error ?? undefined} />;
  if (!me)
    return (
      <LiveLoading message="Your team is no longer part of this auction. Ask the organizer for a new PIN." />
    );

  const cur = snapshot.currency;
  const p = snapshot.currentPlayer;
  const bidding = snapshot.live.phase === "bidding" && snapshot.status === "live";
  const nextMin = snapshot.live.nextMinimumBid;
  const inc = incrementFor(snapshot.live.currentBid ?? p?.basePrice ?? 0, { minIncrement: snapshot.minIncrement, incrementRules: snapshot.incrementRules });
  const maxBid = me.maxBid ?? 0;
  const leader = snapshot.teams.find((t) => t.id === snapshot.live.currentBidderTeamId);
  const quick = nextMin === null ? [] : [nextMin, nextMin + inc, nextMin + inc * 4].filter((v, i, a) => a.indexOf(v) === i);
  const canBid = bidding && snapshot.allowCaptainBidding && !leading && nextMin !== null && maxBid >= nextMin && !pending;
  const blockedReason = !snapshot.allowCaptainBidding
    ? "The organizer is placing bids for this auction."
    : me.squadSize >= me.maxSquadSize
      ? "Your squad is full."
      : nextMin !== null && maxBid < nextMin
        ? `Your limit for this player is ${formatMoney(maxBid, cur)}.`
        : null;

  async function place(amount: number) {
    if (amount > maxBid) return toast.error(`Your limit for this player is ${formatMoney(maxBid, cur)}`);
    const ok = await bid(amount);
    if (ok) {
      navigator.vibrate?.(30);
      setCustom("");
    }
  }

  return (
    <div className="arena-bg flex min-h-dvh flex-col text-white">
      {/* Team header */}
      <header className="sticky top-0 z-20 border-b border-arena-line bg-arena/90 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <span className="size-3 rounded-full" style={{ background: me.color }} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xl font-extrabold uppercase leading-tight">{me.name}</p>
            <p className="truncate text-xs text-white/50">{snapshot.name}</p>
          </div>
          <ConnectionPill connection={connection} />
          <button
            className="rounded-lg p-2 text-white/50 hover:bg-white/10"
            aria-label="Leave"
            onClick={async () => {
              await api("/api/captain/logout", { method: "POST" }).catch(() => undefined);
              router.replace("/join");
            }}
          >
            <LogOut className="size-4" />
          </button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-white/5 py-1.5">
            <p className="font-display text-lg font-extrabold leading-tight text-emerald-400 tabular">{formatMoney(me.remaining, cur)}</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/40">Remaining</p>
          </div>
          <div className="rounded-lg bg-white/5 py-1.5">
            <p className="font-display text-lg font-extrabold leading-tight tabular">{formatMoney(me.spent, cur)}</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/40">Spent</p>
          </div>
          <div className="rounded-lg bg-white/5 py-1.5">
            <p className="font-display text-lg font-extrabold leading-tight tabular">
              {me.squadSize}/{me.maxSquadSize}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/40">Squad</p>
          </div>
        </div>
      </header>

      <main className="flex-1 space-y-4 p-4">
        {snapshot.status === "paused" && <div className="rounded-xl bg-amber-500 px-4 py-2 text-center text-sm font-bold text-black">Auction paused</div>}

        {!p ? (
          <div className="rounded-2xl border border-arena-line bg-arena-panel p-8 text-center">
            <Gavel className="mx-auto size-10 text-gold/70" />
            <p className="mt-3 font-display text-2xl font-extrabold uppercase">
              {snapshot.status === "draft" ? "Auction starts soon" : snapshot.status === "completed" ? "Auction complete" : "Waiting for the next player"}
            </p>
            <p className="mt-1 text-sm text-white/50">Keep this screen open — it updates live.</p>
          </div>
        ) : (
          <div className={cn("rounded-2xl border bg-arena-panel p-4", leading ? "animate-glow border-gold/60" : "border-arena-line")}>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <CategoryTag name={p.category} color={snapshot.categories.find((c) => c.name === p.category)?.color} />
                <h2 className="mt-2 font-display text-3xl font-extrabold uppercase leading-none">{p.name}</h2>
                <p className="mt-1 text-sm text-white/60">
                  {p.role}
                  {p.bowlingStyle !== "N/A" ? ` · ${p.bowlingStyle}` : ""} · base {formatMoney(p.basePrice, cur)}
                </p>
              </div>
              {snapshot.live.phase === "bidding" && <TimerRing remainingMs={remaining} totalSeconds={snapshot.timerSeconds} size={84} paused={snapshot.status === "paused"} />}
            </div>
            <div className="mt-4 flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-white/40">
                  {snapshot.live.phase === "sold" ? "Sold for" : snapshot.live.currentBid === null ? "Opening at" : "Current bid"}
                </p>
                <p key={snapshot.live.currentBid ?? 0} className="animate-bid-pop font-display text-5xl font-extrabold leading-none text-gold tabular">
                  {formatMoney(snapshot.live.currentBid ?? p.basePrice, cur)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-white/40">Leader</p>
                <p className={cn("flex items-center justify-end gap-1 font-display text-xl font-extrabold uppercase", leading ? "text-gold" : "text-white/80")}>
                  {leading && <Crown className="size-4" />}
                  {leading ? "You" : (leader?.name ?? "—")}
                </p>
              </div>
            </div>
            {snapshot.live.phase === "sold" && (
              <p className="mt-3 rounded-lg bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-emerald-300">
                {snapshot.live.lastResult?.teamId === teamId ? "🎉 This player joins your squad!" : `Sold to ${leader?.name ?? "another team"}`}
              </p>
            )}
            {snapshot.live.phase === "unsold" && <p className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-sm font-semibold text-red-300">Unsold</p>}
          </div>
        )}

        {/* Bid controls */}
        {p && snapshot.live.phase === "bidding" && nextMin !== null && (
          <div className="space-y-3">
            {leading ? (
              <div className="rounded-2xl border border-gold/40 bg-gold/10 p-4 text-center">
                <p className="font-display text-2xl font-extrabold uppercase text-gold">You&apos;re the highest bidder</p>
                <p className="text-sm text-white/60">Hold tight — the hammer falls when the timer ends.</p>
              </div>
            ) : (
              <>
                <Button
                  size="xl"
                  variant="accent"
                  className="h-20 w-full text-2xl font-extrabold"
                  disabled={!canBid}
                  loading={pending}
                  onClick={() => place(nextMin)}
                >
                  <Gavel className="!size-6" /> Bid {formatMoney(nextMin, cur)}
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  {quick.slice(1).map((amt) => (
                    <Button key={amt} size="lg" variant="secondary" className="bg-white/10 text-white hover:bg-white/15" disabled={!canBid || amt > maxBid} onClick={() => place(amt)}>
                      {formatMoney(amt, cur)}
                    </Button>
                  ))}
                </div>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Math.round(Number(custom));
                    if (!Number.isFinite(n) || n < nextMin) return toast.error(`Minimum bid is ${formatMoney(nextMin, cur)}`);
                    void place(n);
                  }}
                >
                  <input
                    type="number"
                    inputMode="numeric"
                    min={nextMin}
                    value={custom}
                    onChange={(e) => setCustom(e.target.value)}
                    placeholder={`Custom (min ${nextMin.toLocaleString()})`}
                    className="h-12 min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-4 text-lg font-semibold outline-none placeholder:text-white/30 focus:border-gold"
                  />
                  <Button type="submit" size="lg" className="h-12 bg-white text-black hover:bg-white/90" disabled={!canBid || !custom}>
                    Bid
                  </Button>
                </form>
                {blockedReason && <p className="text-center text-sm font-semibold text-amber-300">{blockedReason}</p>}
                {!blockedReason && <p className="text-center text-xs text-white/40">Your limit for this player: {formatMoney(maxBid, cur)}</p>}
              </>
            )}
          </div>
        )}

        {/* Squad */}
        <section className="rounded-2xl border border-arena-line bg-arena-panel">
          <button className="flex w-full items-center gap-2 px-4 py-3 text-left" onClick={() => setShowSquad((s) => !s)}>
            <Users className="size-4 text-gold" />
            <span className="flex-1 font-display text-lg font-extrabold uppercase">My squad ({me.squadSize})</span>
            <ChevronDown className={cn("size-4 transition", showSquad && "rotate-180")} />
          </button>
          {showSquad && (
            <ul className="border-t border-arena-line px-4 py-2">
              {me.squad.length === 0 && <li className="py-3 text-sm text-white/40">No players yet.</li>}
              {me.squad.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    <b>{s.name}</b> <span className="text-white/45">· {s.role} · {s.category}</span>
                    {s.acquisition === "retained" && <span className="ml-1 text-xs text-gold">(retained)</span>}
                  </span>
                  <span className="font-semibold tabular">{formatMoney(s.price, cur)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {snapshot.rules && (
          <section className="rounded-2xl border border-arena-line bg-arena-panel">
            <button className="flex w-full items-center gap-2 px-4 py-3 text-left" onClick={() => setShowRules((s) => !s)}>
              <ScrollText className="size-4 text-gold" />
              <span className="flex-1 font-display text-lg font-extrabold uppercase">Auction rules</span>
              <ChevronDown className={cn("size-4 transition", showRules && "rotate-180")} />
            </button>
            {showRules && <p className="whitespace-pre-wrap border-t border-arena-line px-4 py-3 text-sm text-white/70">{snapshot.rules}</p>}
          </section>
        )}
      </main>
      <ResultOverlay snapshot={snapshot} durationMs={2500} />
    </div>
  );
}
