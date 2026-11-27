import type { Acquisition, PlayerStatus } from "./types";

export interface StatsPlayer {
  id: string;
  name: string;
  category: string;
  role: string;
  status: PlayerStatus;
  teamId: string | null;
  price: number | null;
  acquisition: Acquisition | null;
}

export interface StatsTeam {
  id: string;
  name: string;
  budget: number;
}

export interface TeamStat {
  teamId: string;
  name: string;
  budget: number;
  spent: number;
  remaining: number;
  players: number;
  retained: number;
  byCategory: Record<string, { count: number; spent: number }>;
}

export interface AuctionStats {
  totalPlayers: number;
  sold: number;
  unsold: number;
  available: number;
  totalSpent: number;
  highest: StatsPlayer | null;
  lowest: StatsPlayer | null;
  averagePrice: number;
  mostExpensiveTeam: TeamStat | null;
  teams: TeamStat[];
  categories: { category: string; count: number; spent: number; average: number }[];
}

export function computeAuctionStats(players: StatsPlayer[], teams: StatsTeam[]): AuctionStats {
  const sold = players.filter((p) => p.status === "sold" && p.teamId);
  const auctioned = sold.filter((p) => p.acquisition !== "retained");
  const pricePool = auctioned.length ? auctioned : sold;

  let highest: StatsPlayer | null = null;
  let lowest: StatsPlayer | null = null;
  for (const p of pricePool) {
    if (!highest || (p.price ?? 0) > (highest.price ?? 0)) highest = p;
    if (!lowest || (p.price ?? 0) < (lowest.price ?? 0)) lowest = p;
  }

  const teamStats: TeamStat[] = teams.map((t) => {
    const mine = sold.filter((p) => p.teamId === t.id);
    const byCategory: TeamStat["byCategory"] = {};
    let spent = 0;
    for (const p of mine) {
      spent += p.price ?? 0;
      const c = (byCategory[p.category] ??= { count: 0, spent: 0 });
      c.count += 1;
      c.spent += p.price ?? 0;
    }
    return {
      teamId: t.id,
      name: t.name,
      budget: t.budget,
      spent,
      remaining: t.budget - spent,
      players: mine.length,
      retained: mine.filter((p) => p.acquisition === "retained").length,
      byCategory,
    };
  });

  const catMap = new Map<string, { count: number; spent: number }>();
  for (const p of sold) {
    const c = catMap.get(p.category) ?? { count: 0, spent: 0 };
    c.count += 1;
    c.spent += p.price ?? 0;
    catMap.set(p.category, c);
  }

  const totalSpent = sold.reduce((s, p) => s + (p.price ?? 0), 0);
  const mostExpensiveTeam = teamStats.reduce<TeamStat | null>(
    (best, t) => (t.spent > 0 && (!best || t.spent > best.spent) ? t : best),
    null,
  );

  return {
    totalPlayers: players.length,
    sold: sold.length,
    unsold: players.filter((p) => p.status === "unsold").length,
    available: players.filter((p) => p.status === "available" || p.status === "live").length,
    totalSpent,
    highest,
    lowest,
    averagePrice: sold.length ? Math.round(totalSpent / sold.length) : 0,
    mostExpensiveTeam,
    teams: teamStats,
    categories: [...catMap.entries()].map(([category, v]) => ({
      category,
      count: v.count,
      spent: v.spent,
      average: v.count ? Math.round(v.spent / v.count) : 0,
    })),
  };
}
