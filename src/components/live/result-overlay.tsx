"use client";

import { useEffect, useState } from "react";
import type { LiveSnapshot } from "@/lib/auction/snapshot";
import { formatMoney } from "@/lib/utils";

/**
 * Animated SOLD / UNSOLD stamp. Shown when a result lands, auto-hides after `durationMs`
 * (the result stays visible in the spotlight card).
 */
export function ResultOverlay({ snapshot, durationMs = 4500 }: { snapshot: LiveSnapshot; durationMs?: number }) {
  const result = snapshot.live.lastResult;
  const showing = (snapshot.live.phase === "sold" || snapshot.live.phase === "unsold") && result;
  const key = result ? `${result.playerId}:${result.at}` : null;
  const [visibleKey, setVisibleKey] = useState<string | null>(null);

  useEffect(() => {
    if (!showing || !key) return;
    const age = Date.now() - new Date(result.at).getTime();
    if (age > durationMs + 3000) return; // stale result (e.g. page opened later) — don't replay
    setVisibleKey(key);
    const t = setTimeout(() => setVisibleKey((k) => (k === key ? null : k)), durationMs);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, showing]);

  if (!showing || visibleKey !== key) return null;
  const team = snapshot.teams.find((t) => t.id === result.teamId);
  const sold = result.outcome === "sold";

  return (
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-black/55 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="text-center">
        <div
          className="animate-stamp inline-block rounded-2xl border-[6px] px-10 py-4 font-display text-7xl font-black uppercase tracking-widest sm:text-[9rem]"
          style={{
            color: sold ? "#34d399" : "#f87171",
            borderColor: sold ? "#34d399" : "#f87171",
            textShadow: `0 0 40px ${sold ? "#10b98188" : "#ef444488"}`,
          }}
        >
          {sold ? "Sold!" : "Unsold"}
        </div>
        <p className="mt-6 font-display text-4xl font-extrabold uppercase text-white sm:text-5xl">{result.playerName}</p>
        {sold && team && (
          <p className="mt-2 text-xl font-semibold text-white/80 sm:text-2xl">
            to <span style={{ color: team.color }}>{team.name}</span> for <span className="text-gold">{formatMoney(result.price, snapshot.currency)}</span>
          </p>
        )}
      </div>
    </div>
  );
}

export function ConnectionPill({ connection }: { connection: string }) {
  const map: Record<string, { label: string; dot: string }> = {
    online: { label: "Live", dot: "bg-emerald-400" },
    connecting: { label: "Connecting", dot: "bg-amber-400 animate-pulse" },
    reconnecting: { label: "Reconnecting", dot: "bg-amber-400 animate-pulse" },
    offline: { label: "Offline · polling", dot: "bg-red-500" },
  };
  const m = map[connection] ?? map.connecting;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-white/70">
      <span className={`size-2 rounded-full ${m.dot}`} /> {m.label}
    </span>
  );
}
