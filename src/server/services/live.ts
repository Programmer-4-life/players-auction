/**
 * Live auction engine.
 *
 * Concurrency model: every mutation of the live state is a single atomic
 * `findOneAndUpdate` conditioned on `live.version` (compare-and-set). Whoever
 * changes the version first wins; everyone else gets 409 STALE with the fresh
 * version and must re-evaluate. Budget-affecting changes elsewhere (squad moves,
 * team edits) also bump the version, so a bid can never be validated against
 * outdated budgets.
 */
import type { Types } from "mongoose";
import { computeStanding, validateBid } from "@/lib/auction/rules";
import { formatMoney } from "@/lib/utils";
import { Auction, AuctionPlayer, AuctionTeam, Bid, type IAuction } from "../models";
import { AppError, conflict, notFound, unprocessable } from "../errors";
import { toObjectId } from "../ids";
import { publishAuctionState } from "../realtime/publisher";
import { settingsOf, toRulePlayer, toRuleTeam } from "./mappers";
import { logEvent } from "./log";

type LeanAuction = IAuction;

const MIN_RESUME_MS = 5_000;

export const staleError = (version: number) =>
  conflict("The auction moved on before your action arrived. Refreshed — please try again.", "STALE", { version });

async function loadAuction(auctionId: string): Promise<LeanAuction> {
  const a = await Auction.findById(toObjectId(auctionId, "Auction")).lean();
  if (!a) throw notFound("Auction");
  return a;
}

function assertVersion(a: LeanAuction, expected: number | undefined) {
  if (expected !== undefined && a.live.version !== expected) throw staleError(a.live.version);
}

/** Atomic CAS on the live version. Returns the updated doc or null when someone else won. */
async function casLive(a: LeanAuction, extraFilter: Record<string, unknown>, update: Record<string, unknown>) {
  const set = (update.$set ?? {}) as Record<string, unknown>;
  const inc = { ...((update.$inc ?? {}) as Record<string, number>), "live.version": 1 };
  return Auction.findOneAndUpdate(
    { _id: a._id, "live.version": a.live.version, ...extraFilter },
    { ...update, $set: set, $inc: inc },
    { new: true },
  ).lean();
}

/** Bump the version and broadcast — used by any change that affects live state (budgets, squads, teams). */
export async function touchLive(auctionId: string) {
  await Auction.updateOne({ _id: toObjectId(auctionId, "Auction") }, { $inc: { "live.version": 1 } });
  await publishAuctionState(auctionId);
}

/** Apply a recorded sale/unsold result to the player row (idempotent). */
export async function reconcile(a: Pick<LeanAuction, "_id" | "live">) {
  const r = a.live?.lastResult;
  if (!r || r.applied) return;
  if (r.outcome === "sold") {
    await AuctionPlayer.updateOne(
      { _id: r.playerId, status: "live" },
      { $set: { status: "sold", team: r.teamId, price: r.price, acquisition: "auction", resultAt: r.at } },
    );
  } else {
    await AuctionPlayer.updateOne(
      { _id: r.playerId, status: "live" },
      { $set: { status: "unsold", team: null, price: null, acquisition: null, resultAt: r.at } },
    );
  }
  await Auction.updateOne(
    { _id: a._id, "live.lastResult.playerId": r.playerId, "live.lastResult.applied": false },
    { $set: { "live.lastResult.applied": true } },
  );
}

// ------------------------------------------------------------------ bidding
export interface PlaceBidInput {
  teamId: string;
  amount: number;
  expectedVersion: number;
  placedBy: "captain" | "organizer";
}

export async function placeBid(auctionId: string, input: PlaceBidInput) {
  const a = await loadAuction(auctionId);
  if (a.status === "paused") throw conflict("The auction is paused.", "PAUSED");
  if (a.status !== "live") throw conflict("The auction is not live.", "NOT_LIVE");
  if (input.placedBy === "captain" && !a.settings.allowCaptainBidding) {
    throw unprocessable("Bidding is controlled by the organizer for this auction.", "CAPTAIN_BIDDING_DISABLED");
  }
  assertVersion(a, input.expectedVersion);
  const lotId = a.live.currentPlayerId;
  if (a.live.phase !== "bidding" || !lotId) throw unprocessable("No player is open for bidding.", "NOT_BIDDING");

  const teamOid = toObjectId(input.teamId, "Team");
  const [team, soldPlayers, lot] = await Promise.all([
    AuctionTeam.findOne({ _id: teamOid, auction: a._id }, { budget: 1, maxSquadSize: 1, categoryBudgets: 1, name: 1 }).lean(),
    AuctionPlayer.find({ auction: a._id, team: teamOid, status: "sold" }, { category: 1, status: 1, team: 1, price: 1 }).lean(),
    AuctionPlayer.findById(lotId, { category: 1, basePrice: 1, name: 1 }).lean(),
  ]);
  if (!lot) throw notFound("Player");

  const settings = settingsOf(a);
  const ruleTeam = team ? toRuleTeam(team) : undefined;
  const standing = ruleTeam ? computeStanding(ruleTeam, soldPlayers.map(toRulePlayer), settings) : undefined;
  const now = Date.now();
  const result = validateBid({
    amount: input.amount,
    team: ruleTeam,
    standing,
    lot: {
      phase: a.live.phase,
      category: lot.category,
      basePrice: lot.basePrice,
      currentBid: a.live.currentBid ?? null,
      currentBidderTeamId: a.live.currentBidderTeamId?.toString() ?? null,
      deadline: a.live.deadline ? a.live.deadline.getTime() : null,
    },
    now,
    categories: a.categories,
    settings,
  });
  if (!result.ok) throw new AppError(422, result.code, result.message);

  const updated = await casLive(
    a,
    { status: "live", "live.phase": "bidding", "live.currentPlayerId": lotId, "live.deadline": { $gt: new Date(now) } },
    {
      $set: {
        "live.currentBid": input.amount,
        "live.currentBidderTeamId": teamOid,
        "live.previousBidderTeamId": a.live.currentBidderTeamId ?? null,
        "live.deadline": new Date(now + settings.timerSeconds * 1000),
      },
      $inc: { "live.bidCount": 1 },
    },
  );
  if (!updated) {
    const fresh = await Auction.findById(a._id, { "live.version": 1 }).lean();
    throw staleError(fresh?.live.version ?? a.live.version + 1);
  }

  await Bid.create({
    auction: a._id,
    auctionPlayer: lotId,
    team: teamOid,
    amount: input.amount,
    version: updated.live.version,
    placedBy: input.placedBy,
  });
  await logEvent(
    a._id,
    "bid",
    `${team!.name} bid ${formatMoney(input.amount, settings.currency)} for ${lot.name}`,
    { teamId: input.teamId, amount: input.amount, playerId: lotId.toString(), version: updated.live.version },
    input.placedBy,
  );
  await publishAuctionState(auctionId);
  return { version: updated.live.version };
}

// ------------------------------------------------------------------ finalize (hammer)
export type FinalizeMode = "timer" | "sell" | "unsold";

export async function finalizeLot(auctionId: string, mode: FinalizeMode, expectedVersion?: number, actor = "system") {
  const a = await loadAuction(auctionId);
  const lotId = a.live.currentPlayerId;
  if (a.live.phase !== "bidding" || !lotId) {
    if (mode === "timer") return { changed: false };
    throw unprocessable("No player is open for bidding.", "NOT_BIDDING");
  }
  const now = Date.now();
  if (mode === "timer") {
    if (a.status !== "live" || !a.live.deadline || a.live.deadline.getTime() > now) return { changed: false };
  } else {
    assertVersion(a, expectedVersion);
    if (mode === "sell" && !a.live.currentBidderTeamId) throw unprocessable("There are no bids on this player yet.", "NO_BIDS");
  }

  const sold = mode !== "unsold" && Boolean(a.live.currentBidderTeamId);
  const extra: Record<string, unknown> = { "live.phase": "bidding", "live.currentPlayerId": lotId };
  if (mode === "timer") extra["live.deadline"] = { $lte: new Date(now) };

  const updated = await casLive(a, extra, {
    $set: {
      "live.phase": sold ? "sold" : "unsold",
      "live.deadline": null,
      "live.pausedRemainingMs": null,
      "live.lastResult": {
        playerId: lotId,
        teamId: sold ? a.live.currentBidderTeamId : null,
        price: sold ? a.live.currentBid : null,
        outcome: sold ? "sold" : "unsold",
        at: new Date(now),
        applied: false,
      },
    },
  });
  if (!updated) {
    if (mode === "timer") return { changed: false };
    throw staleError(a.live.version + 1);
  }
  await reconcile(updated);

  const [player, team] = await Promise.all([
    AuctionPlayer.findById(lotId, { name: 1 }).lean(),
    sold ? AuctionTeam.findById(a.live.currentBidderTeamId, { name: 1 }).lean() : Promise.resolve(null),
  ]);
  if (sold) {
    await logEvent(
      a._id,
      "player_sold",
      `SOLD: ${player?.name} to ${team?.name} for ${formatMoney(a.live.currentBid, a.settings.currency)}`,
      { playerId: lotId.toString(), teamId: a.live.currentBidderTeamId?.toString(), price: a.live.currentBid, mode },
      actor,
    );
  } else {
    await logEvent(a._id, "player_unsold", `UNSOLD: ${player?.name}`, { playerId: lotId.toString(), mode }, actor);
  }
  await publishAuctionState(auctionId);
  return { changed: true, version: updated.live.version };
}

/** Idempotent; safe to call from any client, timer or state read. */
export async function finalizeIfExpired(auctionId: string) {
  try {
    return await finalizeLot(auctionId, "timer");
  } catch (err) {
    if (err instanceof AppError) return { changed: false };
    throw err;
  }
}

// ------------------------------------------------------------------ present next player
export interface PresentInput {
  auctionPlayerId?: string;
  category?: string;
  includeUnsold?: boolean;
  expectedVersion?: number;
}

export async function presentPlayer(auctionId: string, input: PresentInput, actor = "organizer") {
  const a = await loadAuction(auctionId);
  if (a.status === "paused") throw conflict("Resume the auction first.", "PAUSED");
  if (a.status !== "live") throw conflict("Start the auction first.", "NOT_LIVE");
  if (a.live.phase === "bidding") throw conflict("Finish the current player first.", "LOT_OPEN");
  assertVersion(a, input.expectedVersion);
  await reconcile(a);

  let candidateId: Types.ObjectId | null = null;
  let prevStatus: "available" | "unsold" = "available";
  if (input.auctionPlayerId) {
    const p = await AuctionPlayer.findOne({ _id: toObjectId(input.auctionPlayerId, "Player"), auction: a._id }, { status: 1 }).lean();
    if (!p) throw notFound("Player");
    if (p.status !== "available" && p.status !== "unsold") throw conflict("That player is not available for auction.", "NOT_AVAILABLE");
    candidateId = p._id;
    prevStatus = p.status;
  } else {
    const pick = async (status: "available" | "unsold") => {
      const match: Record<string, unknown> = { auction: a._id, status };
      if (input.category) match.category = input.category;
      const [doc] = await AuctionPlayer.aggregate<{ _id: Types.ObjectId }>([{ $match: match }, { $sample: { size: 1 } }, { $project: { _id: 1 } }]);
      return doc?._id ?? null;
    };
    candidateId = await pick("available");
    if (!candidateId && input.includeUnsold) {
      candidateId = await pick("unsold");
      prevStatus = "unsold";
    }
    if (!candidateId) {
      throw unprocessable(input.category ? `No ${input.category} players left in the pool.` : "No players left in the pool.", "POOL_EMPTY");
    }
  }

  const claimed = await AuctionPlayer.findOneAndUpdate({ _id: candidateId, status: prevStatus }, { $set: { status: "live" } }, { new: true }).lean();
  if (!claimed) throw staleError(a.live.version);

  const now = Date.now();
  const updated = await casLive(
    a,
    { status: "live", "live.phase": { $in: ["idle", "sold", "unsold"] } },
    {
      $set: {
        "live.phase": "bidding",
        "live.currentPlayerId": claimed._id,
        "live.currentBid": null,
        "live.currentBidderTeamId": null,
        "live.previousBidderTeamId": null,
        "live.bidCount": 0,
        "live.deadline": new Date(now + a.settings.timerSeconds * 1000),
        "live.pausedRemainingMs": null,
        "live.lotStartedAt": new Date(now),
        "live.lastResult": null,
      },
    },
  );
  if (!updated) {
    await AuctionPlayer.updateOne({ _id: claimed._id, status: "live" }, { $set: { status: prevStatus } });
    throw staleError(a.live.version + 1);
  }
  await logEvent(
    a._id,
    "player_presented",
    `${claimed.name} (${claimed.category}) is up — base ${formatMoney(claimed.basePrice, a.settings.currency)}`,
    { playerId: claimed._id.toString() },
    actor,
  );
  await publishAuctionState(auctionId);
  return { version: updated.live.version, playerId: claimed._id.toString() };
}

// ------------------------------------------------------------------ organizer controls
export type ControlAction =
  | "start"
  | "pause"
  | "resume"
  | "complete"
  | "reopen"
  | "sell"
  | "unsold"
  | "withdraw"
  | "undo-bid"
  | "undo-result"
  | "reset-timer";

export async function control(auctionId: string, action: ControlAction, expectedVersion?: number, actor = "organizer") {
  switch (action) {
    case "sell":
      return finalizeLot(auctionId, "sell", expectedVersion, actor);
    case "unsold":
      return finalizeLot(auctionId, "unsold", expectedVersion, actor);
    case "undo-bid":
      return undoBid(auctionId, expectedVersion, actor);
    case "undo-result":
      return undoResult(auctionId, expectedVersion, actor);
  }

  const a = await loadAuction(auctionId);
  assertVersion(a, expectedVersion);
  const now = Date.now();
  let updated: LeanAuction | null = null;

  switch (action) {
    case "start": {
      if (a.status !== "draft") throw conflict("Only draft auctions can be started.");
      const [teams, players] = await Promise.all([
        AuctionTeam.countDocuments({ auction: a._id }),
        AuctionPlayer.countDocuments({ auction: a._id, status: { $in: ["available", "unsold"] } }),
      ]);
      if (teams < 2) throw unprocessable("Add at least two teams before starting.", "NOT_READY");
      if (players < 1) throw unprocessable("Add players to the pool before starting.", "NOT_READY");
      updated = await casLive(a, { status: "draft" }, { $set: { status: "live", startedAt: new Date(now), "live.phase": "idle" } });
      if (updated) await logEvent(a._id, "auction_started", "Auction started", {}, actor);
      break;
    }
    case "reopen": {
      if (a.status !== "completed") throw conflict("Only completed auctions can be reopened.");
      updated = await casLive(a, { status: "completed" }, { $set: { status: "live", completedAt: null, "live.phase": "idle" } });
      if (updated) await logEvent(a._id, "auction_reopened", "Auction reopened", {}, actor);
      break;
    }
    case "pause": {
      if (a.status !== "live") throw conflict("The auction is not live.");
      if (a.live.phase === "bidding" && a.live.deadline && a.live.deadline.getTime() <= now) {
        await finalizeIfExpired(auctionId);
        return control(auctionId, "pause", undefined, actor);
      }
      const remaining = a.live.phase === "bidding" && a.live.deadline ? Math.max(0, a.live.deadline.getTime() - now) : null;
      updated = await casLive(a, { status: "live" }, { $set: { status: "paused", "live.deadline": null, "live.pausedRemainingMs": remaining } });
      if (updated) await logEvent(a._id, "auction_paused", "Auction paused", {}, actor);
      break;
    }
    case "resume": {
      if (a.status !== "paused") throw conflict("The auction is not paused.");
      const set: Record<string, unknown> = { status: "live", "live.pausedRemainingMs": null };
      if (a.live.phase === "bidding") {
        const ms = Math.max(a.live.pausedRemainingMs ?? a.settings.timerSeconds * 1000, MIN_RESUME_MS);
        set["live.deadline"] = new Date(now + ms);
      }
      updated = await casLive(a, { status: "paused" }, { $set: set });
      if (updated) await logEvent(a._id, "auction_resumed", "Auction resumed", {}, actor);
      break;
    }
    case "complete": {
      if (a.status !== "live" && a.status !== "paused") throw conflict("The auction is not running.");
      await reconcile(a);
      if (a.live.phase === "bidding" && a.live.currentPlayerId) {
        await AuctionPlayer.updateOne({ _id: a.live.currentPlayerId, status: "live" }, { $set: { status: "available" } });
      }
      updated = await casLive(
        a,
        {},
        {
          $set: {
            status: "completed",
            completedAt: new Date(now),
            "live.phase": "idle",
            "live.currentPlayerId": null,
            "live.currentBid": null,
            "live.currentBidderTeamId": null,
            "live.previousBidderTeamId": null,
            "live.deadline": null,
            "live.pausedRemainingMs": null,
          },
        },
      );
      if (updated) await logEvent(a._id, "auction_completed", "Auction completed", {}, actor);
      break;
    }
    case "withdraw": {
      if (a.live.phase !== "bidding" || !a.live.currentPlayerId) throw unprocessable("No player is on the block.", "NOT_BIDDING");
      const lotId = a.live.currentPlayerId;
      updated = await casLive(
        a,
        { "live.phase": "bidding", "live.currentPlayerId": lotId },
        {
          $set: {
            "live.phase": "idle",
            "live.currentPlayerId": null,
            "live.currentBid": null,
            "live.currentBidderTeamId": null,
            "live.previousBidderTeamId": null,
            "live.bidCount": 0,
            "live.deadline": null,
            "live.pausedRemainingMs": null,
          },
        },
      );
      if (updated) {
        await AuctionPlayer.updateOne({ _id: lotId, status: "live" }, { $set: { status: "available" } });
        await Bid.updateMany({ auction: a._id, auctionPlayer: lotId, voided: false }, { $set: { voided: true } });
        const p = await AuctionPlayer.findById(lotId, { name: 1 }).lean();
        await logEvent(a._id, "result_undone", `${p?.name} withdrawn and returned to the pool`, { playerId: lotId.toString() }, actor);
      }
      break;
    }
    case "reset-timer": {
      if (a.live.phase !== "bidding") throw unprocessable("No player is on the block.", "NOT_BIDDING");
      const ms = a.settings.timerSeconds * 1000;
      updated = await casLive(
        a,
        { "live.phase": "bidding" },
        a.status === "paused" ? { $set: { "live.pausedRemainingMs": ms } } : { $set: { "live.deadline": new Date(now + ms) } },
      );
      break;
    }
  }

  if (!updated) throw staleError(a.live.version + 1);
  await publishAuctionState(auctionId);
  return { version: updated.live.version };
}

async function undoBid(auctionId: string, expectedVersion: number | undefined, actor: string) {
  const a = await loadAuction(auctionId);
  assertVersion(a, expectedVersion);
  const lotId = a.live.currentPlayerId;
  if (a.live.phase !== "bidding" || !lotId) throw unprocessable("Undo bid works while a player is on the block.", "NOT_BIDDING");
  const bids = await Bid.find({ auction: a._id, auctionPlayer: lotId, voided: false }).sort({ version: -1 }).limit(3).lean();
  if (!bids.length) throw unprocessable("There are no bids to undo.", "NO_BIDS");
  const [last, prev, prevPrev] = bids;
  const ms = a.settings.timerSeconds * 1000;
  const updated = await casLive(
    a,
    { "live.phase": "bidding", "live.currentPlayerId": lotId },
    {
      $set: {
        "live.currentBid": prev?.amount ?? null,
        "live.currentBidderTeamId": prev?.team ?? null,
        "live.previousBidderTeamId": prevPrev?.team ?? null,
        "live.bidCount": Math.max(0, (a.live.bidCount ?? 1) - 1),
        ...(a.status === "paused" ? { "live.pausedRemainingMs": ms } : { "live.deadline": new Date(Date.now() + ms) }),
      },
    },
  );
  if (!updated) throw staleError(a.live.version + 1);
  await Bid.updateOne({ _id: last._id }, { $set: { voided: true } });
  const team = await AuctionTeam.findById(last.team, { name: 1 }).lean();
  await logEvent(
    a._id,
    "bid_undone",
    `Bid of ${formatMoney(last.amount, a.settings.currency)} by ${team?.name ?? "team"} undone`,
    { bidId: last._id.toString(), amount: last.amount },
    actor,
  );
  await publishAuctionState(auctionId);
  return { version: updated.live.version };
}

async function undoResult(auctionId: string, expectedVersion: number | undefined, actor: string) {
  const a = await loadAuction(auctionId);
  assertVersion(a, expectedVersion);
  if (a.live.phase === "bidding") throw conflict("Withdraw or finish the current player before undoing a result.", "LOT_OPEN");
  await reconcile(a);

  let target = a.live.lastResult
    ? await AuctionPlayer.findOne({ _id: a.live.lastResult.playerId, status: { $in: ["sold", "unsold"] } }).lean()
    : null;
  if (!target) {
    target = await AuctionPlayer.findOne({
      auction: a._id,
      resultAt: { $ne: null },
      $or: [{ status: "unsold" }, { status: "sold", acquisition: "auction" }],
    })
      .sort({ resultAt: -1 })
      .lean();
  }
  if (!target) throw unprocessable("There is no auction result to undo.", "NOTHING_TO_UNDO");

  const updated = await casLive(
    a,
    { "live.phase": { $ne: "bidding" } },
    {
      $set: {
        "live.phase": "idle",
        "live.currentPlayerId": null,
        "live.currentBid": null,
        "live.currentBidderTeamId": null,
        "live.previousBidderTeamId": null,
        "live.bidCount": 0,
        "live.deadline": null,
        "live.lastResult": null,
      },
    },
  );
  if (!updated) throw staleError(a.live.version + 1);
  await AuctionPlayer.updateOne(
    { _id: target._id, status: target.status },
    { $set: { status: "available", team: null, price: null, acquisition: null, resultAt: null } },
  );
  await Bid.updateMany({ auction: a._id, auctionPlayer: target._id, voided: false }, { $set: { voided: true } });
  const what = target.status === "sold" ? `sale of ${target.name} (${formatMoney(target.price, a.settings.currency)})` : `unsold result for ${target.name}`;
  await logEvent(a._id, "result_undone", `Undid ${what} — player returned to the pool`, { playerId: target._id.toString(), previous: target.status, price: target.price }, actor);
  await publishAuctionState(auctionId);
  return { version: updated.live.version };
}
