"use client";

import { Crown } from "lucide-react";
import type { LiveSnapshot, LiveTeam } from "@/lib/auction/snapshot";
import { cn, formatMoney, formatMoneyShort, initials } from "@/lib/utils";

function TeamLogo({ team, className }: { team: LiveTeam; className?: string }) {
  if (team.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={team.logoUrl} alt={team.name} className={cn("rounded-lg object-cover", className)} />;
  }
  return (
    <div className={cn("grid place-items-center rounded-lg font-display font-extrabold text-black/80", className)} style={{ background: team.color }}>
      {initials(team.name)}
    </div>
  );
}

/** Left column: every team's budget, spend and squad. Highlights the current leader. */
export function TeamsBoard({
  snapshot,
  renderAction,
  dense = false,
}: {
  snapshot: LiveSnapshot;
  /** Optional per-team action (organizer "bid for team" buttons). */
  renderAction?: (team: LiveTeam) => React.ReactNode;
  dense?: boolean;
}) {
  const cur = snapshot.currency;
  const leaderId = snapshot.live.phase === "bidding" || snapshot.live.phase === "sold" ? snapshot.live.currentBidderTeamId : null;

  return (
    <div className="flex flex-col gap-2.5">
      {snapshot.teams.map((t) => {
        const leading = t.id === leaderId;
        const pct = t.budget ? Math.max(0, Math.min(100, (t.remaining / t.budget) * 100)) : 0;
        const full = t.squadSize >= t.maxSquadSize;
        return (
          <div
            key={t.id}
            className={cn(
              "relative overflow-hidden rounded-2xl border bg-arena-panel transition-all",
              leading ? "border-gold/70 shadow-[0_0_0_1px_rgb(245_179_1/0.4),0_0_30px_-4px_rgb(245_179_1/0.45)]" : "border-arena-line",
            )}
          >
            <div className="absolute inset-y-0 left-0 w-1" style={{ background: t.color }} />
            <div className={cn("pl-4 pr-3", dense ? "py-2.5" : "py-3")}>
              <div className="flex items-center gap-3">
                <TeamLogo team={t} className={dense ? "size-9 text-sm" : "size-11 text-base"} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate font-display text-lg font-extrabold uppercase leading-tight text-white">
                    {t.name}
                    {leading && <Crown className="size-4 shrink-0 text-gold" />}
                  </p>
                  <p className="truncate text-xs text-white/50">{t.captainName ? `Capt. ${t.captainName}` : " "}</p>
                </div>
                <div className="text-right">
                  <p className="font-display text-xl font-extrabold leading-tight text-emerald-400 tabular">{formatMoneyShort(t.remaining, cur)}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-white/40">left</p>
                </div>
              </div>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: pct < 20 ? "#ef4444" : pct < 45 ? "#f59e0b" : "#10b981" }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-white/55 tabular">
                <span>Budget {formatMoneyShort(t.budget, cur)}</span>
                <span>Spent {formatMoneyShort(t.spent, cur)}</span>
                <span className={cn(full && "text-red-400")}>
                  Squad {t.squadSize}/{t.maxSquadSize}
                </span>
              </div>
              {renderAction && <div className="mt-2.5">{renderAction(t)}</div>}
              {!renderAction && t.maxBid !== null && snapshot.live.phase === "bidding" && (
                <p className="mt-1 text-[11px] text-white/40">Max bid on this player: {formatMoney(t.maxBid, cur)}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
