import { checkAssignment, computeStanding } from "@/lib/auction/rules";
import { formatMoney } from "@/lib/utils";
import { Auction, AuctionPlayer, AuctionTeam, type IAuctionPlayer } from "../models";
import { AppError, conflict, notFound } from "../errors";
import { toObjectId } from "../ids";
import { publishAuctionState } from "../realtime/publisher";
import { getOwnedAuction, toAuctionPlayerDTO } from "./auctions";
import { reconcile, staleError } from "./live";
import { logEvent } from "./log";
import { settingsOf, toRulePlayer, toRuleTeam } from "./mappers";

export interface MoveInput {
  auctionPlayerId: string;
  /** null = back to the available pool */
  toTeamId: string | null;
  /** Price to charge the destination team (defaults to current price or base price). */
  price?: number;
}

/**
 * Move a player between squads / the pool. Runs the same budget, squad-size and
 * category validation as live bidding (minus the reserve rule), and claims the
 * auction's live version so it can never interleave with a live sale.
 */
export async function movePlayer(ownerId: string, auctionId: string, input: MoveInput) {
  const a = await getOwnedAuction(ownerId, auctionId);
  await reconcile(a);
  const player = await AuctionPlayer.findOne({ _id: toObjectId(input.auctionPlayerId, "Player"), auction: a._id }).lean();
  if (!player) throw notFound("Player");
  if (player.status === "live") throw conflict("This player is on the block right now.", "LOT_OPEN");

  const fromTeamId = player.status === "sold" ? (player.team?.toString() ?? null) : null;
  const settings = settingsOf(a);

  let set: Partial<IAuctionPlayer>;
  let message: string;
  let toTeamName: string | null = null;

  if (input.toTeamId === null) {
    if (player.status !== "sold") return { player: toAuctionPlayerDTO(player), changed: false };
    set = { status: "available", team: null, price: null, acquisition: null, resultAt: null };
    message = `${player.name} moved back to the pool`;
  } else {
    const team = await AuctionTeam.findOne({ _id: toObjectId(input.toTeamId, "Team"), auction: a._id }).lean();
    if (!team) throw notFound("Team");
    toTeamName = team.name;
    const price = input.price ?? player.price ?? player.basePrice;
    if (fromTeamId === team._id.toString() && price === player.price) return { player: toAuctionPlayerDTO(player), changed: false };

    // Standing of the destination team without this player (handles same-team price edits).
    const squad = await AuctionPlayer.find(
      { auction: a._id, team: team._id, status: "sold", _id: { $ne: player._id } },
      { category: 1, status: 1, team: 1, price: 1 },
    ).lean();
    const ruleTeam = toRuleTeam(team);
    const standing = computeStanding(ruleTeam, squad.map(toRulePlayer), settings);
    const check = checkAssignment({ team: ruleTeam, standing, category: player.category, amount: price, categories: a.categories, settings, applyReserve: false });
    if (!check.ok) throw new AppError(422, check.code, `${team.name}: ${check.message}`);

    const acquisition = a.status === "draft" ? "retained" : fromTeamId ? (player.acquisition ?? "manual") : "manual";
    set = { status: "sold", team: team._id, price, acquisition, resultAt: player.resultAt ?? new Date() };
    message =
      fromTeamId === team._id.toString()
        ? `${player.name}'s price in ${team.name} changed to ${formatMoney(price, settings.currency)}`
        : a.status === "draft"
          ? `${player.name} retained by ${team.name} for ${formatMoney(price, settings.currency)}`
          : `${player.name} assigned to ${team.name} for ${formatMoney(price, settings.currency)}`;
  }

  // Claim the version: fails if a bid/sale/other move happened since we read the auction.
  const claimed = await Auction.findOneAndUpdate(
    { _id: a._id, "live.version": a.live.version },
    { $inc: { "live.version": 1 } },
    { new: true, projection: { "live.version": 1 } },
  ).lean();
  if (!claimed) throw staleError(a.live.version + 1);

  const updated = await AuctionPlayer.findOneAndUpdate(
    { _id: player._id, status: player.status, team: player.team ?? null },
    { $set: set },
    { new: true },
  ).lean();
  if (!updated) throw conflict("This player was changed by someone else. Refresh and try again.", "STALE");

  await logEvent(a._id, a.status === "draft" && input.toTeamId ? "player_retained" : "player_moved", message, {
    playerId: player._id.toString(),
    fromTeamId,
    toTeamId: input.toTeamId,
    toTeamName,
    price: set.price ?? null,
  });
  if (a.status === "live" || a.status === "paused") await publishAuctionState(auctionId);
  return { player: toAuctionPlayerDTO(updated), changed: true };
}
