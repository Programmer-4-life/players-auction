import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppError } from "@/server/errors";
import { Auction, AuctionLog, AuctionPlayer, AuctionTeam, Bid, Player, Team, User } from "@/server/models";
import { createAuction, duplicateAuction, getAuctionDetail } from "@/server/services/auctions";
import { control, finalizeIfExpired, placeBid, presentPlayer } from "@/server/services/live";
import { buildSnapshot } from "@/server/services/snapshot";
import { movePlayer } from "@/server/services/squads";
import { clearDb, startDb, stopDb } from "./helpers/db";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const baseSettings = {
  currency: "Rs.",
  totalBudget: 100_000,
  minSquadSize: 0,
  maxSquadSize: 6,
  defaultBasePrice: 1000,
  minIncrement: 1000,
  incrementRules: [],
  maxBid: null,
  timerSeconds: 20,
  enforceReserve: false,
  allowCaptainBidding: true,
  rules: "",
};

const categories = [
  { name: "Platinum", basePrice: 12_000, maxBudgetPerTeam: 40_000, maxPlayersPerTeam: null, color: "#a5b4fc", order: 0 },
  { name: "Gold", basePrice: 8_000, maxBudgetPerTeam: 30_000, maxPlayersPerTeam: null, color: "#fbbf24", order: 1 },
];

async function setup(overrides: Partial<typeof baseSettings> = {}) {
  const user = await User.create({ email: "organizer@example.com", name: "Org" });
  const ownerId = user._id.toString();
  const [abdullah, furqan] = await Team.create([
    { owner: ownerId, name: "Team Abdullah", defaultBudget: 100_000, maxSquadSize: 6 },
    { owner: ownerId, name: "Team Furqan", defaultBudget: 100_000, maxSquadSize: 6 },
  ]);
  const players = await Player.create([
    { owner: ownerId, name: "Star Batter", role: "Batsman", category: "Platinum", basePrice: 12_000 },
    { owner: ownerId, name: "Gold Bowler", role: "Bowler", category: "Gold", basePrice: 8_000 },
    { owner: ownerId, name: "Gold Keeper", role: "Wicketkeeper", category: "Gold", basePrice: 8_000 },
  ]);
  const auction = await createAuction(ownerId, {
    name: "NayaPay Tech Cricket Tournament 2026",
    description: "",
    date: null,
    settings: { ...baseSettings, ...overrides },
    categories,
    teamIds: [abdullah._id.toString(), furqan._id.toString()],
    playerIds: players.map((p) => p._id.toString()),
  });
  const teams = await AuctionTeam.find({ auction: auction.id }).sort({ order: 1 }).lean();
  const aps = await AuctionPlayer.find({ auction: auction.id }).lean();
  const teamA = teams.find((t) => t.name === "Team Abdullah")!._id.toString();
  const teamF = teams.find((t) => t.name === "Team Furqan")!._id.toString();
  const star = aps.find((p) => p.name === "Star Batter")!._id.toString();
  return { ownerId, auctionId: auction.id, teamA, teamF, star, aps };
}

const version = async (auctionId: string) => (await Auction.findById(auctionId).lean())!.live.version;
const expire = (auctionId: string) => Auction.updateOne({ _id: auctionId }, { $set: { "live.deadline": new Date(Date.now() - 1000) } });

async function startAndPresent(auctionId: string, playerId: string) {
  await control(auctionId, "start");
  await presentPlayer(auctionId, { auctionPlayerId: playerId });
}

async function bid(auctionId: string, teamId: string, amount: number) {
  return placeBid(auctionId, { teamId, amount, expectedVersion: await version(auctionId), placedBy: "captain" });
}

describe("live bidding — the Abdullah vs Furqan example", () => {
  it("runs the full flow: bids, timer expiry, sale, budget deduction, squad update", async () => {
    const { auctionId, teamA, teamF, star } = await setup();
    await startAndPresent(auctionId, star);

    await bid(auctionId, teamA, 12_000);
    await bid(auctionId, teamF, 13_000);
    await bid(auctionId, teamA, 14_000);
    await bid(auctionId, teamF, 15_000);

    let snap = await buildSnapshot(auctionId);
    expect(snap.live.currentBid).toBe(15_000);
    expect(snap.live.currentBidderTeamId).toBe(teamF);
    expect(snap.live.previousBidderTeamId).toBe(teamA);
    expect(snap.live.nextMinimumBid).toBe(16_000);
    expect(snap.bids).toHaveLength(4);

    // Timer has not expired yet → finalize is a no-op.
    expect((await finalizeIfExpired(auctionId)).changed).toBe(false);

    await expire(auctionId);
    expect((await finalizeIfExpired(auctionId)).changed).toBe(true);

    snap = await buildSnapshot(auctionId);
    expect(snap.live.phase).toBe("sold");
    expect(snap.live.lastResult).toMatchObject({ outcome: "sold", teamId: teamF, price: 15_000, playerName: "Star Batter" });
    const furqan = snap.teams.find((t) => t.id === teamF)!;
    expect(furqan.spent).toBe(15_000);
    expect(furqan.remaining).toBe(85_000);
    expect(furqan.squad.map((p) => p.name)).toEqual(["Star Batter"]);
    expect(snap.teams.find((t) => t.id === teamA)!.remaining).toBe(100_000);

    const player = await AuctionPlayer.findById(star).lean();
    expect(player).toMatchObject({ status: "sold", price: 15_000, acquisition: "auction" });
  });

  it("marks a player unsold when the timer expires with no bids", async () => {
    const { auctionId, star } = await setup();
    await startAndPresent(auctionId, star);
    await expire(auctionId);
    await finalizeIfExpired(auctionId);
    expect((await AuctionPlayer.findById(star).lean())!.status).toBe("unsold");
  });
});

describe("concurrency", () => {
  it("accepts exactly one of two simultaneous bids on the same version", async () => {
    const { auctionId, teamA, teamF, star } = await setup();
    await startAndPresent(auctionId, star);
    const v = await version(auctionId);
    const results = await Promise.allSettled([
      placeBid(auctionId, { teamId: teamA, amount: 12_000, expectedVersion: v, placedBy: "captain" }),
      placeBid(auctionId, { teamId: teamF, amount: 12_000, expectedVersion: v, placedBy: "captain" }),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect((failed[0].reason as AppError).code).toBe("STALE");
    expect(await Bid.countDocuments({ auction: auctionId })).toBe(1);
  });

  it("rejects stale bids that would overwrite a newer bid", async () => {
    const { auctionId, teamA, teamF, star } = await setup();
    await startAndPresent(auctionId, star);
    const v = await version(auctionId);
    await placeBid(auctionId, { teamId: teamA, amount: 12_000, expectedVersion: v, placedBy: "captain" });
    await expect(placeBid(auctionId, { teamId: teamF, amount: 13_000, expectedVersion: v, placedBy: "captain" })).rejects.toMatchObject({
      code: "STALE",
    });
  });

  it("sells a player only once even when many clients finalize at the same time", async () => {
    const { auctionId, teamA, star } = await setup();
    await startAndPresent(auctionId, star);
    await bid(auctionId, teamA, 12_000);
    await expire(auctionId);
    const results = await Promise.all(Array.from({ length: 8 }, () => finalizeIfExpired(auctionId)));
    expect(results.filter((r) => r.changed)).toHaveLength(1);
    expect(await AuctionLog.countDocuments({ auction: auctionId, type: "player_sold" })).toBe(1);
  });

  it("rejects a bid after the deadline even if the hammer has not fallen yet", async () => {
    const { auctionId, teamA, star } = await setup();
    await startAndPresent(auctionId, star);
    await expire(auctionId);
    await expect(bid(auctionId, teamA, 12_000)).rejects.toMatchObject({ code: "TIMER_EXPIRED" });
  });
});

describe("budget rules (server-side)", () => {
  it("blocks bids beyond remaining and category budgets", async () => {
    const { auctionId, teamA, teamF, star } = await setup({ totalBudget: 20_000 });
    await startAndPresent(auctionId, star);
    await expect(bid(auctionId, teamA, 21_000)).rejects.toMatchObject({ code: "INSUFFICIENT_BUDGET" });
    await bid(auctionId, teamA, 12_000);
    await expect(bid(auctionId, teamF, 41_000)).rejects.toMatchObject({ code: "INSUFFICIENT_BUDGET" });
  });

  it("rejects bids from teams not in the auction", async () => {
    const { auctionId, star } = await setup();
    await startAndPresent(auctionId, star);
    await expect(bid(auctionId, "0123456789abcdef01234567", 12_000)).rejects.toMatchObject({ code: "NOT_PARTICIPATING" });
  });

  it("blocks bidding while paused and restores remaining time on resume", async () => {
    const { auctionId, teamA, star } = await setup();
    await startAndPresent(auctionId, star);
    await control(auctionId, "pause");
    await expect(bid(auctionId, teamA, 12_000)).rejects.toMatchObject({ code: "PAUSED" });
    const paused = (await Auction.findById(auctionId).lean())!;
    expect(paused.live.deadline).toBeNull();
    expect(paused.live.pausedRemainingMs).toBeGreaterThan(15_000);
    await control(auctionId, "resume");
    const resumed = (await Auction.findById(auctionId).lean())!;
    expect(resumed.live.deadline!.getTime()).toBeGreaterThan(Date.now() + 15_000);
  });

  it("captain bidding can be disabled (organizer-only mode)", async () => {
    const { auctionId, teamA, star } = await setup({ allowCaptainBidding: false });
    await startAndPresent(auctionId, star);
    await expect(bid(auctionId, teamA, 12_000)).rejects.toMatchObject({ code: "CAPTAIN_BIDDING_DISABLED" });
    await placeBid(auctionId, { teamId: teamA, amount: 12_000, expectedVersion: await version(auctionId), placedBy: "organizer" });
  });
});

describe("undo", () => {
  it("undo bid restores the previous highest bid", async () => {
    const { auctionId, teamA, teamF, star } = await setup();
    await startAndPresent(auctionId, star);
    await bid(auctionId, teamA, 12_000);
    await bid(auctionId, teamF, 13_000);
    await control(auctionId, "undo-bid", await version(auctionId));
    const snap = await buildSnapshot(auctionId);
    expect(snap.live.currentBid).toBe(12_000);
    expect(snap.live.currentBidderTeamId).toBe(teamA);
    expect(snap.bids).toHaveLength(1);
  });

  it("undo result returns a sold player to the pool and refunds the budget", async () => {
    const { auctionId, teamA, star } = await setup();
    await startAndPresent(auctionId, star);
    await bid(auctionId, teamA, 12_000);
    await control(auctionId, "sell");
    expect((await buildSnapshot(auctionId)).teams.find((t) => t.id === teamA)!.spent).toBe(12_000);
    await control(auctionId, "undo-result", await version(auctionId));
    const snap = await buildSnapshot(auctionId);
    expect(snap.teams.find((t) => t.id === teamA)!.spent).toBe(0);
    expect(snap.live.phase).toBe("idle");
    expect((await AuctionPlayer.findById(star).lean())!.status).toBe("available");
  });
});

describe("squad management", () => {
  it("moves players between teams with validation and budget recalculation", async () => {
    const { ownerId, auctionId, teamA, teamF, star } = await setup();
    await startAndPresent(auctionId, star);
    await bid(auctionId, teamA, 30_000);
    await control(auctionId, "sell");

    await movePlayer(ownerId, auctionId, { auctionPlayerId: star, toTeamId: teamF });
    let detail = await getAuctionDetail(ownerId, auctionId);
    expect(detail.teams.find((t) => t.id === teamA)!.spent).toBe(0);
    expect(detail.teams.find((t) => t.id === teamF)!.spent).toBe(30_000);

    // Category budget (Platinum 40k) blocks an over-priced reassignment.
    await expect(movePlayer(ownerId, auctionId, { auctionPlayerId: star, toTeamId: teamA, price: 45_000 })).rejects.toMatchObject({
      code: "CATEGORY_BUDGET",
    });

    await movePlayer(ownerId, auctionId, { auctionPlayerId: star, toTeamId: null });
    detail = await getAuctionDetail(ownerId, auctionId);
    expect(detail.players.find((p) => p.id === star)).toMatchObject({ status: "available", teamId: null, price: null });
  });

  it("other users cannot touch someone else's auction", async () => {
    const { auctionId, star } = await setup();
    const intruder = await User.create({ email: "intruder@example.com" });
    await expect(movePlayer(intruder._id.toString(), auctionId, { auctionPlayerId: star, toTeamId: null })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("reuse auction", () => {
  it("creates a new auction and leaves the original intact, optionally retaining squads", async () => {
    const { ownerId, auctionId, teamA, star } = await setup();
    await startAndPresent(auctionId, star);
    await bid(auctionId, teamA, 12_000);
    await control(auctionId, "sell");
    await control(auctionId, "complete");

    const copy = await duplicateAuction(ownerId, auctionId, {
      name: "Season 2",
      includeTeams: true,
      includePlayers: true,
      carryOverSquads: true,
      refreshFromLibrary: false,
    });
    expect(copy.id).not.toBe(auctionId);
    expect(copy.status).toBe("draft");
    expect(copy.sourceAuctionId).toBe(auctionId);

    const original = await getAuctionDetail(ownerId, auctionId);
    expect(original.auction.status).toBe("completed");
    expect(original.players.find((p) => p.id === star)).toMatchObject({ status: "sold", price: 12_000 });

    const reused = await getAuctionDetail(ownerId, copy.id);
    expect(reused.teams).toHaveLength(2);
    expect(reused.teams.map((t) => t.captainPin)).not.toContain(original.teams[0].captainPin);
    expect(reused.players).toHaveLength(3);
    const retained = reused.players.find((p) => p.name === "Star Batter")!;
    expect(retained).toMatchObject({ status: "sold", acquisition: "retained", price: 12_000 });
    expect(reused.players.filter((p) => p.status === "available")).toHaveLength(2);
  });
});
