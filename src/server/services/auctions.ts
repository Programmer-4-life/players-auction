import type { Types } from "mongoose";
import type { z } from "zod";
import type { AuctionDetailDTO, AuctionListItemDTO, AuctionPlayerDTO, AuctionTeamDTO } from "@/lib/dto";
import type {
  auctionPlayerSchema,
  auctionTeamSchema,
  createAuctionSchema,
  duplicateSchema,
  updateAuctionSchema,
} from "@/lib/validators/auction";
import { resolveImages } from "@/lib/validators/common";
import { computeStandings } from "@/lib/auction/rules";
import type { AuctionStatus } from "@/lib/auction/types";
import { settingsOf, toRulePlayer, toRuleTeam } from "./mappers";
import { TEAM_COLORS } from "@/lib/utils";
import {
  Auction,
  AuctionLog,
  AuctionPlayer,
  AuctionTeam,
  Bid,
  Player,
  Team,
  type IAuction,
  type IAuctionPlayer,
  type IAuctionTeam,
  type IPlayer,
  type ITeam,
} from "../models";
import { badRequest, conflict, notFound } from "../errors";
import { idStr, mediaUrl, newCaptainPin, newDisplayCode, toObjectId } from "../ids";
import { logEvent } from "./log";
import { touchLive } from "./live";

type CreateAuction = z.output<typeof createAuctionSchema>;
type UpdateAuction = z.output<typeof updateAuctionSchema>;
type AuctionTeamData = z.output<typeof auctionTeamSchema>;
type AuctionPlayerData = z.output<typeof auctionPlayerSchema>;
type DuplicateData = z.output<typeof duplicateSchema>;

// ------------------------------------------------------------------ serializers
export function toAuctionDetailDTO(a: IAuction): AuctionDetailDTO {
  return {
    id: a._id.toString(),
    name: a.name,
    description: a.description,
    date: a.date ? a.date.toISOString() : null,
    status: a.status,
    archived: a.archived,
    displayCode: a.displayCode,
    settings: settingsOf(a),
    categories: [...a.categories].sort((x, y) => x.order - y.order),
    sourceAuctionId: idStr(a.sourceAuctionId),
    startedAt: a.startedAt?.toISOString() ?? null,
    completedAt: a.completedAt?.toISOString() ?? null,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
    phase: a.live?.phase ?? "idle",
    version: a.live?.version ?? 0,
  };
}

export function toAuctionPlayerDTO(p: IAuctionPlayer): AuctionPlayerDTO {
  return {
    id: p._id.toString(),
    sourcePlayerId: idStr(p.sourcePlayerId),
    name: p.name,
    imageUrl: mediaUrl("auction-player", p._id, p.imageUrl, p.updatedAt),
    role: p.role,
    bowlingStyle: p.bowlingStyle,
    battingStyle: p.battingStyle ?? "",
    notes: p.notes ?? "",
    category: p.category,
    basePrice: p.basePrice,
    status: p.status,
    teamId: idStr(p.team),
    price: p.price ?? null,
    acquisition: p.acquisition ?? null,
    resultAt: p.resultAt?.toISOString() ?? null,
  };
}

function toAuctionTeamDTO(t: IAuctionTeam, standing: { spent: number; remaining: number; squadSize: number }): AuctionTeamDTO {
  return {
    id: t._id.toString(),
    sourceTeamId: idStr(t.sourceTeamId),
    name: t.name,
    logoUrl: mediaUrl("auction-team-logo", t._id, t.logoUrl, t.updatedAt),
    captainName: t.captainName ?? "",
    captainImageUrl: mediaUrl("auction-team-captain", t._id, t.captainImageUrl, t.updatedAt),
    color: t.color,
    budget: t.budget,
    maxSquadSize: t.maxSquadSize ?? null,
    categoryBudgets: t.categoryBudgets ?? [],
    captainPin: t.captainPin,
    order: t.order,
    spent: standing.spent,
    remaining: standing.remaining,
    squadSize: standing.squadSize,
  };
}

// ------------------------------------------------------------------ helpers
export async function getOwnedAuction(ownerId: string, id: string) {
  const a = await Auction.findOne({ _id: toObjectId(id, "Auction"), owner: ownerId }).lean();
  if (!a) throw notFound("Auction");
  return a;
}

async function uniquePin(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const pin = newCaptainPin();
    if (!(await AuctionTeam.exists({ captainPin: pin }))) return pin;
  }
  throw new Error("Could not allocate a unique captain PIN");
}

async function uniqueDisplayCode(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = newDisplayCode();
    if (!(await Auction.exists({ displayCode: code }))) return code;
  }
  throw new Error("Could not allocate a display code");
}

function basePriceFor(category: string, fallback: number, a: Pick<IAuction, "categories">) {
  return a.categories.find((c) => c.name === category)?.basePrice ?? fallback;
}

function teamSnapshot(t: ITeam, auction: IAuction, ownerId: string, order: number, pin: string) {
  return {
    auction: auction._id,
    owner: ownerId,
    sourceTeamId: t._id,
    name: t.name,
    logoUrl: t.logoUrl,
    captainName: t.captainName,
    captainImageUrl: t.captainImageUrl,
    color: t.color || TEAM_COLORS[order % TEAM_COLORS.length],
    budget: auction.settings.totalBudget || t.defaultBudget,
    maxSquadSize: null,
    categoryBudgets: t.categoryBudgets ?? [],
    captainPin: pin,
    order,
  };
}

function playerSnapshot(p: IPlayer, auction: IAuction, ownerId: string, order: number) {
  return {
    auction: auction._id,
    owner: ownerId,
    sourcePlayerId: p._id,
    name: p.name,
    imageUrl: p.imageUrl,
    role: p.role,
    bowlingStyle: p.bowlingStyle,
    battingStyle: p.battingStyle,
    notes: p.notes,
    category: p.category,
    basePrice: basePriceFor(p.category, p.basePrice, auction),
    status: "available" as const,
    order,
  };
}

async function maybeTouch(a: Pick<IAuction, "_id" | "status">) {
  if (a.status === "live" || a.status === "paused") await touchLive(a._id.toString());
}

// ------------------------------------------------------------------ auctions
export async function listAuctions(ownerId: string, filter: { status?: AuctionStatus; archived?: boolean } = {}) {
  const match: Record<string, unknown> = { owner: toObjectId(ownerId) };
  if (filter.status) match.status = filter.status;
  if (filter.archived !== undefined) match.archived = filter.archived;
  const auctions = await Auction.find(match, { name: 1, description: 1, date: 1, status: 1, archived: 1, sourceAuctionId: 1, createdAt: 1, updatedAt: 1 })
    .sort({ updatedAt: -1 })
    .lean();
  const ids = auctions.map((a) => a._id);
  const [teamCounts, playerCounts] = await Promise.all([
    AuctionTeam.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { auction: { $in: ids } } }, { $group: { _id: "$auction", n: { $sum: 1 } } }]),
    AuctionPlayer.aggregate<{ _id: Types.ObjectId; n: number; sold: number }>([
      { $match: { auction: { $in: ids } } },
      { $group: { _id: "$auction", n: { $sum: 1 }, sold: { $sum: { $cond: [{ $eq: ["$status", "sold"] }, 1, 0] } } } },
    ]),
  ]);
  const tc = new Map(teamCounts.map((t) => [t._id.toString(), t.n]));
  const pc = new Map(playerCounts.map((p) => [p._id.toString(), p]));
  return auctions.map<AuctionListItemDTO>((a) => ({
    id: a._id.toString(),
    name: a.name,
    description: a.description,
    date: a.date?.toISOString() ?? null,
    status: a.status,
    archived: a.archived,
    teamCount: tc.get(a._id.toString()) ?? 0,
    playerCount: pc.get(a._id.toString())?.n ?? 0,
    soldCount: pc.get(a._id.toString())?.sold ?? 0,
    sourceAuctionId: idStr(a.sourceAuctionId),
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  }));
}

export async function createAuction(ownerId: string, input: CreateAuction) {
  const auction = await Auction.create({
    owner: ownerId,
    name: input.name,
    description: input.description,
    date: input.date,
    status: "draft",
    displayCode: await uniqueDisplayCode(),
    settings: input.settings,
    categories: input.categories,
  });
  const a = auction.toObject();
  if (input.teamIds.length) await addTeamsFromLibrary(ownerId, a._id.toString(), input.teamIds);
  if (input.playerIds.length) await addPlayersFromLibrary(ownerId, a._id.toString(), input.playerIds);
  await logEvent(a._id, "auction_created", `Auction "${a.name}" created`);
  return toAuctionDetailDTO(a);
}

export async function getAuctionDetail(ownerId: string, id: string) {
  const a = await getOwnedAuction(ownerId, id);
  const [teams, players] = await Promise.all([
    AuctionTeam.find({ auction: a._id }).sort({ order: 1, createdAt: 1 }).lean(),
    AuctionPlayer.find({ auction: a._id }).sort({ order: 1, createdAt: 1 }).lean(),
  ]);
  const settings = settingsOf(a);
  const standings = computeStandings(teams.map(toRuleTeam), players.map(toRulePlayer), settings);
  return {
    auction: toAuctionDetailDTO(a),
    teams: teams.map((t) => toAuctionTeamDTO(t, standings.get(t._id.toString())!)),
    players: players.map(toAuctionPlayerDTO),
  };
}

export async function updateAuction(ownerId: string, id: string, input: UpdateAuction, opts: { applyBasePrices?: boolean } = {}) {
  const a = await getOwnedAuction(ownerId, id);
  const set: Record<string, unknown> = {};
  if (input.name !== undefined) set.name = input.name;
  if (input.description !== undefined) set.description = input.description;
  if (input.date !== undefined) set.date = input.date;
  if (input.archived !== undefined) set.archived = input.archived;
  if (input.settings) set.settings = input.settings;
  if (input.categories) {
    const newNames = new Set(input.categories.map((c) => c.name));
    const used = await AuctionPlayer.distinct("category", { auction: a._id });
    const missing = used.filter((n: string) => !newNames.has(n));
    if (missing.length) {
      throw conflict(`Categories in use by players cannot be removed or renamed: ${missing.join(", ")}. Change those players' category first.`);
    }
    set.categories = input.categories;
  }
  const updated = await Auction.findOneAndUpdate({ _id: a._id, owner: ownerId }, { $set: set }, { new: true, runValidators: true }).lean();
  if (!updated) throw notFound("Auction");

  if (input.categories && opts.applyBasePrices) {
    // Update base prices of players that have not been auctioned yet.
    await Promise.all(
      input.categories.map((c) =>
        AuctionPlayer.updateMany({ auction: a._id, category: c.name, status: { $in: ["available", "unsold"] } }, { $set: { basePrice: c.basePrice } }),
      ),
    );
  }
  if (input.settings || input.categories) await logEvent(a._id, "settings_changed", "Auction configuration updated");
  if (input.settings && input.settings.totalBudget !== a.settings.totalBudget && a.status === "draft") {
    // Keep teams aligned with the global budget while still in draft (per-team overrides can be edited after).
    await AuctionTeam.updateMany({ auction: a._id, budget: a.settings.totalBudget }, { $set: { budget: input.settings.totalBudget } });
  }
  await maybeTouch(updated);
  return toAuctionDetailDTO(updated);
}

export async function deleteAuction(ownerId: string, id: string) {
  const a = await getOwnedAuction(ownerId, id);
  await Promise.all([
    AuctionTeam.deleteMany({ auction: a._id }),
    AuctionPlayer.deleteMany({ auction: a._id }),
    Bid.deleteMany({ auction: a._id }),
    AuctionLog.deleteMany({ auction: a._id }),
  ]);
  await Auction.deleteOne({ _id: a._id, owner: ownerId });
}

/**
 * Create a NEW auction from an existing one (reuse / duplicate).
 * The source auction and its history are never modified.
 */
export async function duplicateAuction(ownerId: string, id: string, opts: DuplicateData) {
  const src = await getOwnedAuction(ownerId, id);
  const created = await Auction.create({
    owner: ownerId,
    name: opts.name,
    description: src.description,
    date: null,
    status: "draft",
    displayCode: await uniqueDisplayCode(),
    settings: src.settings,
    categories: src.categories,
    sourceAuctionId: src._id,
  });
  const a = created.toObject();

  const teamMap = new Map<string, Types.ObjectId>();
  if (opts.includeTeams) {
    const srcTeams = await AuctionTeam.find({ auction: src._id }).sort({ order: 1 }).lean();
    const libraryTeams = opts.refreshFromLibrary
      ? new Map(
          (await Team.find({ owner: ownerId, _id: { $in: srcTeams.map((t) => t.sourceTeamId).filter(Boolean) } }).lean()).map((t) => [
            t._id.toString(),
            t,
          ]),
        )
      : new Map<string, ITeam>();
    for (const t of srcTeams) {
      const lib = t.sourceTeamId ? libraryTeams.get(t.sourceTeamId.toString()) : undefined;
      const doc = await AuctionTeam.create({
        auction: a._id,
        owner: ownerId,
        sourceTeamId: t.sourceTeamId,
        name: lib?.name ?? t.name,
        logoUrl: lib?.logoUrl ?? t.logoUrl,
        captainName: lib?.captainName ?? t.captainName,
        captainImageUrl: lib?.captainImageUrl ?? t.captainImageUrl,
        color: lib?.color ?? t.color,
        budget: t.budget,
        maxSquadSize: t.maxSquadSize,
        categoryBudgets: t.categoryBudgets,
        captainPin: await uniquePin(),
        order: t.order,
      });
      teamMap.set(t._id.toString(), doc._id);
    }
  }

  if (opts.includePlayers) {
    const srcPlayers = await AuctionPlayer.find({ auction: src._id }).sort({ order: 1 }).lean();
    const libraryPlayers = opts.refreshFromLibrary
      ? new Map(
          (await Player.find({ owner: ownerId, _id: { $in: srcPlayers.map((p) => p.sourcePlayerId).filter(Boolean) } }).lean()).map((p) => [
            p._id.toString(),
            p,
          ]),
        )
      : new Map<string, IPlayer>();
    const docs = srcPlayers.map((p, i) => {
      const lib = p.sourcePlayerId ? libraryPlayers.get(p.sourcePlayerId.toString()) : undefined;
      const newTeam = opts.carryOverSquads && p.status === "sold" && p.team ? teamMap.get(p.team.toString()) : undefined;
      return {
        auction: a._id,
        owner: ownerId,
        sourcePlayerId: p.sourcePlayerId,
        name: lib?.name ?? p.name,
        imageUrl: lib?.imageUrl ?? p.imageUrl,
        role: lib?.role ?? p.role,
        bowlingStyle: lib?.bowlingStyle ?? p.bowlingStyle,
        battingStyle: lib?.battingStyle ?? p.battingStyle,
        notes: lib?.notes ?? p.notes,
        category: p.category,
        basePrice: p.basePrice,
        status: newTeam ? ("sold" as const) : ("available" as const),
        team: newTeam ?? null,
        price: newTeam ? (p.price ?? p.basePrice) : null,
        acquisition: newTeam ? ("retained" as const) : null,
        resultAt: newTeam ? new Date() : null,
        order: i,
      };
    });
    if (docs.length) await AuctionPlayer.insertMany(docs);
  }

  await logEvent(a._id, "auction_created", `Created from "${src.name}"`, { sourceAuctionId: src._id.toString() });
  return toAuctionDetailDTO(a);
}

// ------------------------------------------------------------------ auction teams
export async function addTeamsFromLibrary(ownerId: string, auctionId: string, teamIds: string[]) {
  const a = await getOwnedAuction(ownerId, auctionId);
  if (a.status === "completed") throw conflict("Reopen the auction before adding teams.");
  const existing = await AuctionTeam.find({ auction: a._id }, { sourceTeamId: 1 }).lean();
  const have = new Set(existing.map((t) => idStr(t.sourceTeamId)));
  const teams = await Team.find({ owner: ownerId, _id: { $in: teamIds.map((t) => toObjectId(t, "Team")) } }).lean();
  let order = existing.length;
  let added = 0;
  for (const t of teams) {
    if (have.has(t._id.toString())) continue;
    await AuctionTeam.create(teamSnapshot(t, a, ownerId, order++, await uniquePin()));
    added++;
  }
  if (added) await logEvent(a._id, "team_changed", `${added} team(s) added`);
  await maybeTouch(a);
  return { added };
}

export async function createAuctionTeam(ownerId: string, auctionId: string, data: AuctionTeamData, saveToLibrary: boolean) {
  const a = await getOwnedAuction(ownerId, auctionId);
  if (a.status === "completed") throw conflict("Reopen the auction before adding teams.");
  const clean = resolveImages(data, ["logoUrl", "captainImageUrl"], "create");
  let sourceTeamId: Types.ObjectId | null = null;
  if (saveToLibrary) {
    const lib = await Team.create({
      owner: ownerId,
      name: clean.name,
      logoUrl: clean.logoUrl,
      captainName: clean.captainName,
      captainImageUrl: clean.captainImageUrl,
      color: clean.color,
      defaultBudget: clean.budget,
      maxSquadSize: clean.maxSquadSize ?? a.settings.maxSquadSize,
      categoryBudgets: clean.categoryBudgets,
    });
    sourceTeamId = lib._id;
  }
  const order = await AuctionTeam.countDocuments({ auction: a._id });
  const t = await AuctionTeam.create({ ...clean, auction: a._id, owner: ownerId, sourceTeamId, captainPin: await uniquePin(), order });
  await logEvent(a._id, "team_changed", `Team "${t.name}" added`);
  await maybeTouch(a);
  return t._id.toString();
}

export async function updateAuctionTeam(ownerId: string, auctionId: string, teamId: string, data: AuctionTeamData) {
  const a = await getOwnedAuction(ownerId, auctionId);
  const team = await AuctionTeam.findOne({ _id: toObjectId(teamId, "Team"), auction: a._id }).lean();
  if (!team) throw notFound("Team");
  // Budget cannot drop below what the team already spent.
  const sold = await AuctionPlayer.find({ auction: a._id, team: team._id, status: "sold" }, { price: 1 }).lean();
  const spent = sold.reduce((s, p) => s + (p.price ?? 0), 0);
  if (data.budget < spent) throw badRequest(`Budget cannot be lower than the ${spent.toLocaleString()} already spent.`);
  const maxSquad = data.maxSquadSize ?? a.settings.maxSquadSize;
  if (sold.length > maxSquad) throw badRequest(`Team already has ${sold.length} players — max squad size cannot be lower.`);
  const update = resolveImages(data, ["logoUrl", "captainImageUrl"], "update");
  await AuctionTeam.updateOne({ _id: team._id }, { $set: update }, { runValidators: true });
  if (team.budget !== data.budget) {
    await logEvent(a._id, "budget_changed", `${data.name} budget changed ${team.budget.toLocaleString()} → ${data.budget.toLocaleString()}`, {
      teamId,
      from: team.budget,
      to: data.budget,
    });
  } else {
    await logEvent(a._id, "team_changed", `Team "${data.name}" updated`);
  }
  await maybeTouch(a);
}

export async function removeAuctionTeam(ownerId: string, auctionId: string, teamId: string) {
  const a = await getOwnedAuction(ownerId, auctionId);
  const team = await AuctionTeam.findOne({ _id: toObjectId(teamId, "Team"), auction: a._id }).lean();
  if (!team) throw notFound("Team");
  if (a.live?.currentBidderTeamId?.equals(team._id) && a.live.phase === "bidding") throw conflict("This team holds the current bid.");
  const squad = await AuctionPlayer.countDocuments({ auction: a._id, team: team._id, status: "sold" });
  if (squad > 0) throw conflict(`"${team.name}" has ${squad} player(s). Move them out before removing the team.`);
  if (a.status !== "draft" && (await Bid.exists({ auction: a._id, team: team._id }))) {
    throw conflict("This team has bidding history in this auction and cannot be removed.");
  }
  await AuctionTeam.deleteOne({ _id: team._id });
  await logEvent(a._id, "team_changed", `Team "${team.name}" removed`);
  await maybeTouch(a);
}

export async function regeneratePin(ownerId: string, auctionId: string, teamId: string) {
  const a = await getOwnedAuction(ownerId, auctionId);
  const pin = await uniquePin();
  const res = await AuctionTeam.findOneAndUpdate(
    { _id: toObjectId(teamId, "Team"), auction: a._id },
    { $set: { captainPin: pin }, $inc: { pinVersion: 1 } },
    { new: true },
  ).lean();
  if (!res) throw notFound("Team");
  await logEvent(a._id, "pin_regenerated", `Captain PIN regenerated for ${res.name}`);
  return { captainPin: pin };
}

// ------------------------------------------------------------------ auction players
export async function addPlayersFromLibrary(ownerId: string, auctionId: string, playerIds: string[]) {
  const a = await getOwnedAuction(ownerId, auctionId);
  if (a.status === "completed") throw conflict("Reopen the auction before adding players.");
  const existing = await AuctionPlayer.find({ auction: a._id }, { sourcePlayerId: 1 }).lean();
  const have = new Set(existing.map((p) => idStr(p.sourcePlayerId)));
  const players = await Player.find({ owner: ownerId, _id: { $in: playerIds.map((p) => toObjectId(p, "Player")) } }).lean();
  const fresh = players.filter((p) => !have.has(p._id.toString()));
  const missingCats = [...new Set(fresh.map((p) => p.category))].filter((c) => !a.categories.some((ac) => ac.name === c));
  if (missingCats.length) {
    // Auto-add categories that the auction does not have yet so no player is orphaned.
    const base = a.categories.length;
    await Auction.updateOne(
      { _id: a._id },
      {
        $push: {
          categories: {
            $each: missingCats.map((name, i) => ({
              name,
              basePrice: fresh.find((p) => p.category === name)?.basePrice ?? a.settings.defaultBasePrice,
              maxBudgetPerTeam: null,
              maxPlayersPerTeam: null,
              color: "#94a3b8",
              order: base + i,
            })),
          },
        },
      },
    );
  }
  const refreshed = missingCats.length ? await getOwnedAuction(ownerId, auctionId) : a;
  const docs = fresh.map((p, i) => playerSnapshot(p, refreshed, ownerId, existing.length + i));
  if (docs.length) await AuctionPlayer.insertMany(docs);
  if (docs.length) await logEvent(a._id, "player_added", `${docs.length} player(s) added to the auction`);
  await maybeTouch(a);
  return { added: docs.length, skipped: players.length - fresh.length, addedCategories: missingCats };
}

export async function createAuctionPlayer(ownerId: string, auctionId: string, data: AuctionPlayerData, saveToLibrary: boolean) {
  const a = await getOwnedAuction(ownerId, auctionId);
  if (a.status === "completed") throw conflict("Reopen the auction before adding players.");
  if (!a.categories.some((c) => c.name === data.category)) throw badRequest(`Category "${data.category}" is not configured for this auction.`);
  const clean = resolveImages(data, ["imageUrl"], "create");
  let sourcePlayerId: Types.ObjectId | null = null;
  if (saveToLibrary) {
    const lib = await Player.create({ ...clean, owner: ownerId });
    sourcePlayerId = lib._id;
  }
  const order = await AuctionPlayer.countDocuments({ auction: a._id });
  const p = await AuctionPlayer.create({ ...clean, auction: a._id, owner: ownerId, sourcePlayerId, status: "available", order });
  await logEvent(a._id, "player_added", `${p.name} added to the auction`);
  await maybeTouch(a);
  return toAuctionPlayerDTO(p.toObject());
}

export async function updateAuctionPlayer(ownerId: string, auctionId: string, playerId: string, data: AuctionPlayerData) {
  const a = await getOwnedAuction(ownerId, auctionId);
  const p = await AuctionPlayer.findOne({ _id: toObjectId(playerId, "Player"), auction: a._id }).lean();
  if (!p) throw notFound("Player");
  if (p.status === "live") throw conflict("This player is on the block right now.");
  if (!a.categories.some((c) => c.name === data.category)) throw badRequest(`Category "${data.category}" is not configured for this auction.`);
  if (p.status === "sold" && p.category !== data.category) {
    throw conflict("Move the player out of their squad before changing category (category budgets would be affected).");
  }
  const update = resolveImages(data, ["imageUrl"], "update");
  const res = await AuctionPlayer.findOneAndUpdate({ _id: p._id }, { $set: update }, { new: true, runValidators: true }).lean();
  await maybeTouch(a);
  return toAuctionPlayerDTO(res!);
}

export async function removeAuctionPlayer(ownerId: string, auctionId: string, playerId: string) {
  const a = await getOwnedAuction(ownerId, auctionId);
  const p = await AuctionPlayer.findOne({ _id: toObjectId(playerId, "Player"), auction: a._id }).lean();
  if (!p) throw notFound("Player");
  if (p.status === "live") throw conflict("This player is on the block right now.");
  if (p.status === "sold") throw conflict(`${p.name} belongs to a squad. Move them back to the pool first.`);
  await AuctionPlayer.deleteOne({ _id: p._id, status: { $in: ["available", "unsold"] } });
  await logEvent(a._id, "player_removed", `${p.name} removed from the auction`);
  await maybeTouch(a);
}

export async function listAuctionPlayers(ownerId: string, auctionId: string) {
  const a = await getOwnedAuction(ownerId, auctionId);
  const players = await AuctionPlayer.find({ auction: a._id }).sort({ order: 1, createdAt: 1 }).lean();
  return players.map(toAuctionPlayerDTO);
}
