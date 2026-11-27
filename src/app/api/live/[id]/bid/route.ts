import { clientIp, parseBody, route } from "@/server/api";
import { badRequest, tooManyRequests, unauthorized } from "@/server/errors";
import { BID_LIMIT, rateLimit } from "@/server/rate-limit";
import { getCaptainSession } from "@/server/captain-session";
import { getSessionUser } from "@/server/session";
import { bidSchema } from "@/lib/validators/auction";
import { getOwnedAuction } from "@/server/services/auctions";
import { placeBid } from "@/server/services/live";

/**
 * Place a bid.
 * - Captains: team comes from their signed PIN session (cannot bid for another team).
 * - Organizer: may bid on behalf of any team in their own auction.
 */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const { id } = await params;
  const body = await parseBody(req, bidSchema);

  let teamId: string;
  let placedBy: "captain" | "organizer";
  const captain = await getCaptainSession();
  if (captain && captain.aid === id && (!body.teamId || body.teamId === captain.tid)) {
    teamId = captain.tid;
    placedBy = "captain";
  } else {
    const user = await getSessionUser();
    if (!user) throw unauthorized("Join the auction with your captain PIN to bid.");
    await getOwnedAuction(user.id, id);
    if (!body.teamId) throw badRequest("teamId is required.");
    teamId = body.teamId;
    placedBy = "organizer";
  }

  if (!rateLimit(`bid:${id}:${teamId}`, BID_LIMIT) || !rateLimit(`bid-ip:${clientIp(req)}`, { capacity: 20, refillPerSecond: 10 })) {
    throw tooManyRequests("Too many bids — slow down.");
  }
  return placeBid(id, { teamId, amount: body.amount, expectedVersion: body.expectedVersion, placedBy });
});
