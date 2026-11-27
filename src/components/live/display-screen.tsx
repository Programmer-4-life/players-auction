"use client";

import { useEffect, useState } from "react";
import { Maximize, Minimize } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { useCountdown, useLiveAuction } from "@/hooks/use-live-auction";
import { SITE } from "@/lib/site";
import { formatMoneyShort } from "@/lib/utils";
import { ActivityFeed } from "./activity-feed";
import { PlayerSpotlight } from "./player-spotlight";
import { ConnectionPill, ResultOverlay } from "./result-overlay";
import { TeamsBoard } from "./teams-board";

export function LiveLoading({ message = "Connecting to the auction…" }: { message?: string }) {
  return (
    <div className="arena-bg grid min-h-dvh place-items-center text-white">
      <div className="flex flex-col items-center gap-4">
        <BrandMark className="size-12 animate-pulse" />
        <p className="text-sm font-semibold text-white/60">{message}</p>
      </div>
    </div>
  );
}

/** Big-screen projector layout: teams | spotlight | activity. */
export function DisplayScreen({ auctionId }: { auctionId: string }) {
  const { snapshot, connection, clockOffset, error } = useLiveAuction(auctionId);
  const remaining = useCountdown(snapshot, clockOffset);
  const [fullscreen, setFullscreen] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  if (!snapshot) return <LiveLoading message={error ?? undefined} />;

  const totalSpent = snapshot.teams.reduce((s, t) => s + t.spent, 0);

  return (
    <div className="arena-bg flex min-h-dvh flex-col text-white">
      <header className="flex items-center gap-4 border-b border-arena-line px-6 py-3">
        <BrandMark className="size-9" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-extrabold uppercase tracking-wide xl:text-3xl">{snapshot.name}</h1>
        </div>
        <div className="hidden items-center gap-6 text-center md:flex">
          {[
            ["Sold", snapshot.counts.sold],
            ["Unsold", snapshot.counts.unsold],
            ["Remaining", snapshot.counts.available],
            ["Spent", formatMoneyShort(totalSpent, snapshot.currency)],
          ].map(([label, value]) => (
            <div key={label as string}>
              <div className="font-display text-2xl font-extrabold leading-none tabular">{value}</div>
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">{label}</div>
            </div>
          ))}
        </div>
        {snapshot.status === "paused" && <span className="rounded-full bg-amber-500 px-3 py-1 text-sm font-bold uppercase text-black">Paused</span>}
        <ConnectionPill connection={connection} />
        <button
          className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white"
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
          aria-label="Toggle fullscreen"
        >
          {fullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
        </button>
      </header>

      <main className="grid flex-1 gap-5 p-5 lg:grid-cols-[minmax(260px,330px)_1fr_minmax(280px,360px)] xl:gap-6 xl:p-6">
        <aside className="order-2 overflow-y-auto lg:order-1 lg:max-h-[calc(100dvh-120px)]">
          <TeamsBoard snapshot={snapshot} />
        </aside>
        <section className="order-1 lg:order-2">
          <PlayerSpotlight snapshot={snapshot} remainingMs={remaining} />
        </section>
        <aside className="order-3 lg:max-h-[calc(100dvh-120px)]">
          <ActivityFeed snapshot={snapshot} className="h-full" />
        </aside>
      </main>

      <footer className="border-t border-arena-line px-6 py-2 text-center text-xs font-semibold uppercase tracking-[0.25em] text-white/35">
        Captains bid at {origin}/join · © {new Date().getFullYear()} {SITE.author}
      </footer>
      <ResultOverlay snapshot={snapshot} />
    </div>
  );
}
