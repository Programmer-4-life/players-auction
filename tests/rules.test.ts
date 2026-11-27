import { describe, expect, it } from "vitest";
import {
  checkAssignment,
  computeStanding,
  incrementFor,
  maxAllowedBid,
  nextMinimumBid,
  reserveAfterNextPurchase,
  validateBid,
} from "@/lib/auction/rules";
import { computeAuctionStats } from "@/lib/auction/stats";
import type { AuctionCategoryConfig, AuctionSettings, RulePlayer, RuleTeam } from "@/lib/auction/types";

const settings: AuctionSettings = {
  currency: "Rs.",
  totalBudget: 100_000,
  minSquadSize: 0,
  maxSquadSize: 5,
  defaultBasePrice: 1000,
  minIncrement: 1000,
  incrementRules: [],
  maxBid: null,
  timerSeconds: 20,
  enforceReserve: false,
  allowCaptainBidding: true,
  rules: "",
};

const categories: AuctionCategoryConfig[] = [
  { name: "Platinum", basePrice: 12_000, maxBudgetPerTeam: 40_000, maxPlayersPerTeam: null, color: "#fff", order: 0 },
  { name: "Gold", basePrice: 8_000, maxBudgetPerTeam: 30_000, maxPlayersPerTeam: 2, color: "#fff", order: 1 },
  { name: "Emerging", basePrice: 1_000, maxBudgetPerTeam: null, maxPlayersPerTeam: null, color: "#fff", order: 2 },
];

const team: RuleTeam = { id: "A", budget: 100_000, maxSquadSize: null, categoryBudgets: [] };
const sold = (id: string, category: string, price: number, teamId = "A"): RulePlayer => ({ id, category, status: "sold", teamId, price });

const lot = (over: Partial<Parameters<typeof validateBid>[0]["lot"]> = {}) => ({
  phase: "bidding",
  category: "Platinum",
  basePrice: 12_000,
  currentBid: null as number | null,
  currentBidderTeamId: null as string | null,
  deadline: Date.now() + 10_000,
  ...over,
});

const bid = (amount: number, players: RulePlayer[] = [], l = lot(), s = settings, t = team) =>
  validateBid({ amount, team: t, standing: computeStanding(t, players, s), lot: l, now: Date.now(), categories, settings: s });

describe("increments", () => {
  it("uses the minimum increment by default", () => {
    expect(incrementFor(12_000, settings)).toBe(1000);
    expect(nextMinimumBid(null, 12_000, settings)).toBe(12_000);
    expect(nextMinimumBid(14_000, 12_000, settings)).toBe(15_000);
  });

  it("applies price-range increment rules (highest matching range wins)", () => {
    const s = { ...settings, incrementRules: [{ fromAmount: 20_000, increment: 2000 }, { fromAmount: 50_000, increment: 5000 }] };
    expect(incrementFor(19_999, s)).toBe(1000);
    expect(incrementFor(20_000, s)).toBe(2000);
    expect(incrementFor(70_000, s)).toBe(5000);
  });
});

describe("validateBid", () => {
  it("accepts the base price as the opening bid", () => {
    expect(bid(12_000)).toEqual({ ok: true });
  });

  it("rejects bids below the minimum increment", () => {
    const r = bid(13_500, [], lot({ currentBid: 13_000, currentBidderTeamId: "B" }));
    expect(r).toMatchObject({ ok: false, code: "BELOW_MINIMUM" });
  });

  it("rejects a team raising its own winning bid", () => {
    expect(bid(14_000, [], lot({ currentBid: 13_000, currentBidderTeamId: "A" }))).toMatchObject({ code: "ALREADY_HIGHEST" });
  });

  it("rejects when the lot is not open or the timer has expired", () => {
    expect(bid(12_000, [], lot({ phase: "sold" }))).toMatchObject({ code: "NOT_BIDDING" });
    expect(bid(12_000, [], lot({ deadline: Date.now() - 1 }))).toMatchObject({ code: "TIMER_EXPIRED" });
  });

  it("rejects non-participating teams", () => {
    const r = validateBid({ amount: 12_000, team: undefined, standing: undefined, lot: lot(), now: Date.now(), categories, settings });
    expect(r).toMatchObject({ code: "NOT_PARTICIPATING" });
  });

  it("rejects bids beyond the remaining budget", () => {
    const players = [sold("1", "Emerging", 90_000)];
    expect(bid(12_000, players)).toMatchObject({ code: "INSUFFICIENT_BUDGET" });
  });

  it("enforces the category budget", () => {
    const players = [sold("1", "Platinum", 30_000)];
    expect(bid(11_000, players, lot({ basePrice: 10_000 }))).toMatchObject({ code: "CATEGORY_BUDGET" });
    expect(bid(10_000, players, lot({ basePrice: 10_000 }))).toEqual({ ok: true });
  });

  it("team-specific category budget overrides the auction default", () => {
    const t: RuleTeam = { ...team, categoryBudgets: [{ category: "Platinum", maxBudget: 15_000 }] };
    expect(bid(16_000, [], lot(), settings, t)).toMatchObject({ code: "CATEGORY_BUDGET" });
  });

  it("enforces category player caps", () => {
    const players = [sold("1", "Gold", 8000), sold("2", "Gold", 8000)];
    expect(bid(8000, players, lot({ category: "Gold", basePrice: 8000 }))).toMatchObject({ code: "CATEGORY_LIMIT" });
  });

  it("enforces the maximum squad size", () => {
    const players = [1, 2, 3, 4, 5].map((i) => sold(String(i), "Emerging", 1000));
    expect(bid(12_000, players)).toMatchObject({ code: "SQUAD_FULL" });
  });

  it("enforces the max bid limit", () => {
    expect(bid(25_000, [], lot(), { ...settings, maxBid: 20_000 })).toMatchObject({ code: "ABOVE_MAX_BID" });
  });

  it("reserve rule keeps enough budget to complete the minimum squad", () => {
    const s = { ...settings, minSquadSize: 5, enforceReserve: true };
    // after buying this player the team needs 4 more at the lowest base price (1000) => reserve 4000
    expect(reserveAfterNextPurchase(computeStanding(team, [], s), s, 1000)).toBe(4000);
    const t: RuleTeam = { ...team, budget: 20_000, categoryBudgets: [] };
    expect(bid(17_000, [], lot(), s, t)).toMatchObject({ code: "RESERVE_REQUIRED" });
    expect(bid(16_000, [], lot(), s, t)).toEqual({ ok: true });
  });
});

describe("maxAllowedBid / checkAssignment", () => {
  it("is the minimum of remaining budget, category budget and max bid", () => {
    const standing = computeStanding(team, [sold("1", "Platinum", 25_000)], settings);
    expect(maxAllowedBid(team, standing, "Platinum", categories, settings)).toBe(15_000);
    expect(maxAllowedBid(team, standing, "Emerging", categories, settings)).toBe(75_000);
  });

  it("validates manual assignments without the reserve rule", () => {
    const s = { ...settings, minSquadSize: 5, enforceReserve: true };
    const t: RuleTeam = { ...team, budget: 20_000 };
    const standing = computeStanding(t, [], s);
    expect(checkAssignment({ team: t, standing, category: "Emerging", amount: 20_000, categories, settings: s, applyReserve: false })).toEqual({ ok: true });
    expect(checkAssignment({ team: t, standing, category: "Emerging", amount: 20_001, categories, settings: s, applyReserve: false })).toMatchObject({
      code: "INSUFFICIENT_BUDGET",
    });
  });
});

describe("computeAuctionStats", () => {
  it("summarises sales by team and category", () => {
    const stats = computeAuctionStats(
      [
        { id: "1", name: "P1", category: "Platinum", role: "Batsman", status: "sold", teamId: "A", price: 15_000, acquisition: "auction" },
        { id: "2", name: "P2", category: "Gold", role: "Bowler", status: "sold", teamId: "B", price: 9_000, acquisition: "auction" },
        { id: "3", name: "P3", category: "Gold", role: "Bowler", status: "unsold", teamId: null, price: null, acquisition: null },
        { id: "4", name: "P4", category: "Emerging", role: "Bowler", status: "available", teamId: null, price: null, acquisition: null },
      ],
      [
        { id: "A", name: "Abdullah XI", budget: 100_000 },
        { id: "B", name: "Furqan XI", budget: 100_000 },
      ],
    );
    expect(stats.sold).toBe(2);
    expect(stats.unsold).toBe(1);
    expect(stats.available).toBe(1);
    expect(stats.highest?.name).toBe("P1");
    expect(stats.lowest?.name).toBe("P2");
    expect(stats.mostExpensiveTeam?.name).toBe("Abdullah XI");
    expect(stats.teams.find((t) => t.teamId === "B")?.remaining).toBe(91_000);
    expect(stats.categories.find((c) => c.category === "Gold")).toMatchObject({ count: 1, spent: 9000 });
  });
});
