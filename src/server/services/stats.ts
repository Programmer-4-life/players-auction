import { computeAuctionStats, type AuctionStats } from "@/lib/auction/stats";
import { Auction, AuctionPlayer, AuctionTeam, Player, Team } from "../models";
import { toObjectId } from "../ids";
import { getOwnedAuction, listAuctions, toAuctionDetailDTO } from "./auctions";
import { toPlayerDTO } from "./library";

export async function dashboardStats(ownerId: string) {
  const owner = toObjectId(ownerId);
  const [totalPlayers, totalTeams, statusCounts, recentAuctions, recentPlayers] = await Promise.all([
    Player.countDocuments({ owner }),
    Team.countDocuments({ owner }),
    Auction.aggregate<{ _id: string; n: number }>([{ $match: { owner } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    listAuctions(ownerId, { archived: false }).then((l) => l.slice(0, 6)),
    Player.find({ owner }, { imageUrl: 0 }).sort({ createdAt: -1 }).limit(6).lean(),
  ]);
  const by = Object.fromEntries(statusCounts.map((s) => [s._id, s.n]));
  return {
    totalPlayers,
    totalTeams,
    totalAuctions: statusCounts.reduce((s, c) => s + c.n, 0),
    completedAuctions: by.completed ?? 0,
    ongoingAuctions: (by.live ?? 0) + (by.paused ?? 0),
    draftAuctions: by.draft ?? 0,
    recentAuctions,
    recentPlayers: recentPlayers.map(toPlayerDTO),
  };
}

export interface AuctionSummary {
  auction: ReturnType<typeof toAuctionDetailDTO>;
  stats: AuctionStats;
  teams: { id: string; name: string; color: string; captainName: string; budget: number }[];
  players: {
    id: string;
    name: string;
    role: string;
    category: string;
    basePrice: number;
    status: string;
    teamId: string | null;
    price: number | null;
    acquisition: string | null;
  }[];
}

export async function auctionSummary(ownerId: string, auctionId: string): Promise<AuctionSummary> {
  const a = await getOwnedAuction(ownerId, auctionId);
  const [teams, players] = await Promise.all([
    AuctionTeam.find({ auction: a._id }, { name: 1, color: 1, captainName: 1, budget: 1, order: 1 }).sort({ order: 1 }).lean(),
    AuctionPlayer.find({ auction: a._id }, { imageUrl: 0, notes: 0 }).sort({ price: -1, name: 1 }).lean(),
  ]);
  const statsPlayers = players.map((p) => ({
    id: p._id.toString(),
    name: p.name,
    category: p.category,
    role: p.role,
    status: p.status,
    teamId: p.team?.toString() ?? null,
    price: p.price ?? null,
    acquisition: p.acquisition ?? null,
  }));
  const statsTeams = teams.map((t) => ({ id: t._id.toString(), name: t.name, budget: t.budget }));
  return {
    auction: toAuctionDetailDTO(a),
    stats: computeAuctionStats(statsPlayers, statsTeams),
    teams: teams.map((t) => ({ id: t._id.toString(), name: t.name, color: t.color, captainName: t.captainName, budget: t.budget })),
    players: players.map((p, i) => ({ ...statsPlayers[i], basePrice: p.basePrice })),
  };
}
