import type { AuctionSettings } from "@/lib/auction/types";
import type { IAuction, IAuctionPlayer, IAuctionTeam } from "../models";
import { idStr } from "../ids";

export function settingsOf(a: Pick<IAuction, "settings">): AuctionSettings {
  const s = a.settings;
  return {
    currency: s.currency ?? "Rs.",
    totalBudget: s.totalBudget,
    minSquadSize: s.minSquadSize ?? 0,
    maxSquadSize: s.maxSquadSize,
    defaultBasePrice: s.defaultBasePrice ?? 0,
    minIncrement: s.minIncrement,
    incrementRules: (s.incrementRules ?? []).map((r) => ({ fromAmount: r.fromAmount, increment: r.increment })),
    maxBid: s.maxBid ?? null,
    timerSeconds: s.timerSeconds,
    enforceReserve: s.enforceReserve ?? false,
    allowCaptainBidding: s.allowCaptainBidding ?? true,
    rules: s.rules ?? "",
  };
}

export const toRuleTeam = (t: Pick<IAuctionTeam, "_id" | "budget" | "maxSquadSize" | "categoryBudgets">) => ({
  id: t._id.toString(),
  budget: t.budget,
  maxSquadSize: t.maxSquadSize ?? null,
  categoryBudgets: (t.categoryBudgets ?? []).map((c) => ({ category: c.category, maxBudget: c.maxBudget ?? null })),
});

export const toRulePlayer = (p: Pick<IAuctionPlayer, "_id" | "category" | "status" | "team" | "price">) => ({
  id: p._id.toString(),
  category: p.category,
  status: p.status,
  teamId: idStr(p.team),
  price: p.price ?? null,
});

/** Aggregation expression: keep https URLs, replace inline data URLs with the marker "data:" (cheap to transfer). */
export const slimImage = (field: string) => ({
  $cond: [{ $eq: [{ $substrCP: [{ $ifNull: [field, ""] }, 0, 5] }, "data:"] }, "data:", field],
});
