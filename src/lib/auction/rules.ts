import type {
  AuctionCategoryConfig,
  AuctionSettings,
  RulePlayer,
  RuleResult,
  RuleTeam,
  TeamStanding,
} from "./types";

/** Increment that applies at a given current bid, honouring price-range rules. */
export function incrementFor(currentBid: number, settings: Pick<AuctionSettings, "minIncrement" | "incrementRules">): number {
  let inc = settings.minIncrement;
  let bestFrom = -Infinity;
  for (const rule of settings.incrementRules ?? []) {
    if (currentBid >= rule.fromAmount && rule.fromAmount > bestFrom && rule.increment > 0) {
      bestFrom = rule.fromAmount;
      inc = rule.increment;
    }
  }
  return Math.max(1, inc);
}

/** Minimum acceptable amount for the next bid on a lot. */
export function nextMinimumBid(
  currentBid: number | null,
  basePrice: number,
  settings: Pick<AuctionSettings, "minIncrement" | "incrementRules">,
): number {
  if (currentBid === null || currentBid === undefined) return basePrice;
  return currentBid + incrementFor(currentBid, settings);
}

export function categoryLimitFor(
  team: RuleTeam,
  categoryName: string,
  categories: AuctionCategoryConfig[],
): number | null {
  const override = team.categoryBudgets?.find((c) => c.category === categoryName);
  if (override && override.maxBudget !== null && override.maxBudget !== undefined) return override.maxBudget;
  const cat = categories.find((c) => c.name === categoryName);
  return cat?.maxBudgetPerTeam ?? null;
}

export function categoryPlayerCapFor(categoryName: string, categories: AuctionCategoryConfig[]): number | null {
  return categories.find((c) => c.name === categoryName)?.maxPlayersPerTeam ?? null;
}

/** Derive budgets/spending/squad size from player assignments (no stored counters). */
export function computeStanding(team: RuleTeam, players: RulePlayer[], settings: Pick<AuctionSettings, "maxSquadSize">): TeamStanding {
  const categorySpent: Record<string, number> = {};
  const categoryCount: Record<string, number> = {};
  let spent = 0;
  let squadSize = 0;
  for (const p of players) {
    if (p.status !== "sold" || p.teamId !== team.id) continue;
    const price = p.price ?? 0;
    spent += price;
    squadSize += 1;
    categorySpent[p.category] = (categorySpent[p.category] ?? 0) + price;
    categoryCount[p.category] = (categoryCount[p.category] ?? 0) + 1;
  }
  return {
    teamId: team.id,
    budget: team.budget,
    spent,
    remaining: team.budget - spent,
    squadSize,
    maxSquadSize: team.maxSquadSize ?? settings.maxSquadSize,
    categorySpent,
    categoryCount,
  };
}

export function computeStandings(teams: RuleTeam[], players: RulePlayer[], settings: Pick<AuctionSettings, "maxSquadSize">) {
  const map = new Map<string, TeamStanding>();
  for (const t of teams) map.set(t.id, computeStanding(t, players, settings));
  return map;
}

/** Lowest base price among configured categories (used for the min-squad reserve). */
export function lowestBasePrice(categories: AuctionCategoryConfig[], settings: Pick<AuctionSettings, "defaultBasePrice">): number {
  const prices = categories.map((c) => c.basePrice).filter((n) => n > 0);
  return prices.length ? Math.min(...prices) : settings.defaultBasePrice;
}

/** Budget a team must keep to still be able to reach the minimum squad after acquiring one more player. */
export function reserveAfterNextPurchase(
  standing: TeamStanding,
  settings: Pick<AuctionSettings, "minSquadSize" | "enforceReserve">,
  minPrice: number,
): number {
  if (!settings.enforceReserve) return 0;
  const stillNeeded = Math.max(0, settings.minSquadSize - (standing.squadSize + 1));
  return stillNeeded * minPrice;
}

export interface AssignmentCheckInput {
  team: RuleTeam;
  standing: TeamStanding;
  category: string;
  amount: number;
  categories: AuctionCategoryConfig[];
  settings: AuctionSettings;
  /** Apply the min-squad reserve rule (live bidding only). */
  applyReserve: boolean;
}

/** Checks shared by live bids and manual squad assignments. */
export function checkAssignment(input: AssignmentCheckInput): RuleResult {
  const { team, standing, category, amount, categories, settings } = input;
  if (!Number.isFinite(amount) || amount < 0 || !Number.isInteger(amount)) {
    return { ok: false, code: "INVALID_AMOUNT", message: "Amount must be a whole, non-negative number." };
  }
  if (standing.squadSize + 1 > standing.maxSquadSize) {
    return { ok: false, code: "SQUAD_FULL", message: `Squad is full (${standing.maxSquadSize} players).` };
  }
  if (amount > standing.remaining) {
    return {
      ok: false,
      code: "INSUFFICIENT_BUDGET",
      message: `Not enough budget: ${standing.remaining.toLocaleString()} remaining.`,
    };
  }
  if (input.applyReserve) {
    const reserve = reserveAfterNextPurchase(standing, settings, lowestBasePrice(categories, settings));
    if (amount > standing.remaining - reserve) {
      return {
        ok: false,
        code: "RESERVE_REQUIRED",
        message: `Must keep ${reserve.toLocaleString()} to complete the minimum squad of ${settings.minSquadSize}.`,
      };
    }
  }
  const catLimit = categoryLimitFor(team, category, categories);
  const catSpent = standing.categorySpent[category] ?? 0;
  if (catLimit !== null && catSpent + amount > catLimit) {
    return {
      ok: false,
      code: "CATEGORY_BUDGET",
      message: `${category} budget exceeded: ${(catLimit - catSpent).toLocaleString()} left of ${catLimit.toLocaleString()}.`,
    };
  }
  const catCap = categoryPlayerCapFor(category, categories);
  if (catCap !== null && (standing.categoryCount[category] ?? 0) + 1 > catCap) {
    return { ok: false, code: "CATEGORY_LIMIT", message: `Maximum ${catCap} ${category} players per team.` };
  }
  return { ok: true };
}

export interface BidCheckInput {
  amount: number;
  team: RuleTeam | undefined;
  standing: TeamStanding | undefined;
  lot: {
    phase: string;
    category: string;
    basePrice: number;
    currentBid: number | null;
    currentBidderTeamId: string | null;
    deadline: number | null;
  };
  now: number;
  categories: AuctionCategoryConfig[];
  settings: AuctionSettings;
}

/** Full server-side validation of a live bid. Pure — no I/O. */
export function validateBid(input: BidCheckInput): RuleResult {
  const { amount, team, standing, lot, now, settings } = input;
  if (lot.phase !== "bidding") return { ok: false, code: "NOT_BIDDING", message: "No player is open for bidding." };
  if (lot.deadline !== null && lot.deadline <= now) {
    return { ok: false, code: "TIMER_EXPIRED", message: "Bidding time has expired." };
  }
  if (!team || !standing) {
    return { ok: false, code: "NOT_PARTICIPATING", message: "This team is not part of the auction." };
  }
  if (lot.currentBidderTeamId === team.id) {
    return { ok: false, code: "ALREADY_HIGHEST", message: "You already hold the highest bid." };
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    return { ok: false, code: "INVALID_AMOUNT", message: "Bid must be a positive whole number." };
  }
  const minimum = nextMinimumBid(lot.currentBid, lot.basePrice, settings);
  if (amount < minimum) {
    return { ok: false, code: "BELOW_MINIMUM", message: `Minimum bid is ${minimum.toLocaleString()}.` };
  }
  if (settings.maxBid !== null && settings.maxBid > 0 && amount > settings.maxBid) {
    return { ok: false, code: "ABOVE_MAX_BID", message: `Maximum bid is ${settings.maxBid.toLocaleString()}.` };
  }
  return checkAssignment({
    team,
    standing,
    category: lot.category,
    amount,
    categories: input.categories,
    settings,
    applyReserve: true,
  });
}

/** Highest amount a team could legally bid on a lot right now (for UI hints). */
export function maxAllowedBid(
  team: RuleTeam,
  standing: TeamStanding,
  category: string,
  categories: AuctionCategoryConfig[],
  settings: AuctionSettings,
): number {
  if (standing.squadSize + 1 > standing.maxSquadSize) return 0;
  let max = standing.remaining - reserveAfterNextPurchase(standing, settings, lowestBasePrice(categories, settings));
  const catLimit = categoryLimitFor(team, category, categories);
  if (catLimit !== null) max = Math.min(max, catLimit - (standing.categorySpent[category] ?? 0));
  const catCap = categoryPlayerCapFor(category, categories);
  if (catCap !== null && (standing.categoryCount[category] ?? 0) + 1 > catCap) return 0;
  if (settings.maxBid !== null && settings.maxBid > 0) max = Math.min(max, settings.maxBid);
  return Math.max(0, max);
}
