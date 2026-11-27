import type { LiveSnapshot, LiveTeam } from "@/lib/auction/snapshot";
import { categoryLimitFor, computeStandings, maxAllowedBid, nextMinimumBid } from "@/lib/auction/rules";
import { Auction, AuctionLog, AuctionPlayer, AuctionTeam, Bid, type IAuctionPlayer, type IAuctionTeam } from "../models";
import { notFound } from "../errors";
import { idStr, mediaUrl, toObjectId } from "../ids";
import { settingsOf, slimImage, toRulePlayer, toRuleTeam } from "./mappers";

const ACTIVITY_TYPES = [
  "player_presented",
  "bid",
  "bid_undone",
  "player_sold",
  "player_unsold",
  "result_undone",
  "auction_started",
  "auction_paused",
  "auction_resumed",
  "auction_completed",
  "player_moved",
  "budget_changed",
];

/** Build the public, secret-free live snapshot of an auction. */
export async function buildSnapshot(auctionId: string): Promise<LiveSnapshot> {
  const a = await Auction.findById(toObjectId(auctionId, "Auction")).lean();
  if (!a) throw notFound("Auction");
  const settings = settingsOf(a);
  const lotId = a.live?.currentPlayerId ?? null;
  const resultPlayerId = a.live?.lastResult?.playerId ?? null;

  const [teams, players, lotPlayer, resultPlayer, bids, activity] = await Promise.all([
    AuctionTeam.aggregate<IAuctionTeam>([
      { $match: { auction: a._id } },
      { $project: { captainPin: 0, pinVersion: 0 } },
      { $addFields: { logoUrl: slimImage("$logoUrl"), captainImageUrl: slimImage("$captainImageUrl") } },
      { $sort: { order: 1, createdAt: 1 } },
    ]),
    AuctionPlayer.find({ auction: a._id }, { imageUrl: 0, notes: 0 }).sort({ resultAt: 1, order: 1 }).lean(),
    lotId
      ? AuctionPlayer.aggregate<IAuctionPlayer>([{ $match: { _id: lotId } }, { $addFields: { imageUrl: slimImage("$imageUrl") } }]).then((r) => r[0] ?? null)
      : Promise.resolve(null),
    resultPlayerId && (!lotId || !resultPlayerId.equals(lotId))
      ? AuctionPlayer.aggregate<IAuctionPlayer>([{ $match: { _id: resultPlayerId } }, { $addFields: { imageUrl: slimImage("$imageUrl") } }]).then(
          (r) => r[0] ?? null,
        )
      : Promise.resolve(null),
    lotId ? Bid.find({ auction: a._id, auctionPlayer: lotId, voided: false }).sort({ version: -1 }).limit(40).lean() : Promise.resolve([]),
    AuctionLog.find({ auction: a._id, type: { $in: ACTIVITY_TYPES } }).sort({ createdAt: -1, _id: -1 }).limit(30).lean(),
  ]);

  const ruleTeams = teams.map(toRuleTeam);
  const standings = computeStandings(ruleTeams, players.map(toRulePlayer), settings);
  const phase = a.live?.phase ?? "idle";
  const biddingOpen = phase === "bidding" && lotPlayer;

  const liveTeams: LiveTeam[] = teams.map((t, i) => {
    const s = standings.get(t._id.toString())!;
    const rt = ruleTeams[i];
    const categoryLimits: Record<string, number | null> = {};
    for (const c of a.categories) categoryLimits[c.name] = categoryLimitFor(rt, c.name, a.categories);
    return {
      id: t._id.toString(),
      name: t.name,
      color: t.color,
      logoUrl: mediaUrl("auction-team-logo", t._id, t.logoUrl, t.updatedAt),
      captainName: t.captainName ?? "",
      captainImageUrl: mediaUrl("auction-team-captain", t._id, t.captainImageUrl, t.updatedAt),
      budget: s.budget,
      spent: s.spent,
      remaining: s.remaining,
      squadSize: s.squadSize,
      maxSquadSize: s.maxSquadSize,
      categorySpent: s.categorySpent,
      categoryLimits,
      maxBid: biddingOpen ? maxAllowedBid(rt, s, lotPlayer.category, a.categories, settings) : null,
      squad: players
        .filter((p) => p.status === "sold" && p.team?.equals(t._id))
        .map((p) => ({ id: p._id.toString(), name: p.name, role: p.role, category: p.category, price: p.price ?? 0, acquisition: p.acquisition ?? null })),
    };
  });

  const counts = { total: players.length, available: 0, sold: 0, unsold: 0 };
  for (const p of players) {
    if (p.status === "available" || p.status === "live") counts.available++;
    else if (p.status === "sold") counts.sold++;
    else if (p.status === "unsold") counts.unsold++;
  }

  const lr = a.live?.lastResult ?? null;
  const lrPlayer = lr ? (lotId && lr.playerId.equals(lotId) ? lotPlayer : resultPlayer) : null;

  return {
    auctionId: a._id.toString(),
    name: a.name,
    status: a.status,
    displayCode: a.displayCode,
    currency: settings.currency,
    timerSeconds: settings.timerSeconds,
    minSquadSize: settings.minSquadSize,
    maxSquadSize: settings.maxSquadSize,
    allowCaptainBidding: settings.allowCaptainBidding,
    rules: settings.rules,
    minIncrement: settings.minIncrement,
    incrementRules: settings.incrementRules,
    maxBidLimit: settings.maxBid,
    categories: [...a.categories].sort((x, y) => x.order - y.order).map((c) => ({
      name: c.name,
      basePrice: c.basePrice,
      maxBudgetPerTeam: c.maxBudgetPerTeam ?? null,
      maxPlayersPerTeam: c.maxPlayersPerTeam ?? null,
      color: c.color,
      order: c.order,
    })),
    live: {
      phase,
      version: a.live?.version ?? 0,
      currentBid: a.live?.currentBid ?? null,
      currentBidderTeamId: idStr(a.live?.currentBidderTeamId),
      previousBidderTeamId: idStr(a.live?.previousBidderTeamId),
      bidCount: a.live?.bidCount ?? 0,
      deadline: a.live?.deadline ? a.live.deadline.getTime() : null,
      pausedRemainingMs: a.live?.pausedRemainingMs ?? null,
      nextMinimumBid: biddingOpen ? nextMinimumBid(a.live.currentBid ?? null, lotPlayer.basePrice, settings) : null,
      lastResult:
        lr && lrPlayer
          ? {
              playerId: lr.playerId.toString(),
              playerName: lrPlayer.name,
              playerImageUrl: mediaUrl("auction-player", lrPlayer._id, lrPlayer.imageUrl, lrPlayer.updatedAt),
              category: lrPlayer.category,
              teamId: idStr(lr.teamId),
              price: lr.price ?? null,
              outcome: lr.outcome,
              at: lr.at.toISOString(),
            }
          : null,
    },
    currentPlayer: lotPlayer
      ? {
          id: lotPlayer._id.toString(),
          name: lotPlayer.name,
          imageUrl: mediaUrl("auction-player", lotPlayer._id, lotPlayer.imageUrl, lotPlayer.updatedAt),
          role: lotPlayer.role,
          bowlingStyle: lotPlayer.bowlingStyle,
          battingStyle: lotPlayer.battingStyle ?? "",
          category: lotPlayer.category,
          basePrice: lotPlayer.basePrice,
          status: lotPlayer.status,
          notes: lotPlayer.notes ?? "",
        }
      : null,
    teams: liveTeams,
    bids: bids.map((b) => ({ id: b._id.toString(), teamId: b.team.toString(), amount: b.amount, at: b.createdAt.toISOString(), placedBy: b.placedBy })),
    activity: activity.map((l) => ({ id: l._id.toString(), type: l.type, message: l.message, at: l.createdAt.toISOString() })),
    counts,
    serverNow: Date.now(),
  };
}
