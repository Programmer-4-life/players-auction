import { clientIp, parseBody, route } from "@/server/api";
import { AppError, tooManyRequests } from "@/server/errors";
import { JOIN_LIMIT, rateLimit } from "@/server/rate-limit";
import { setCaptainCookie } from "@/server/captain-session";
import { joinSchema } from "@/lib/validators/auction";
import { Auction, AuctionTeam } from "@/server/models";

/** Exchange a team captain PIN for a signed captain session cookie. */
export const POST = route(async (req) => {
  // Strict limit to make PIN brute-forcing impractical.
  if (!rateLimit(`join:${clientIp(req)}`, JOIN_LIMIT)) throw tooManyRequests("Too many attempts. Wait a minute and try again.");
  const { pin } = await parseBody(req, joinSchema);
  const team = await AuctionTeam.findOne({ captainPin: pin }, { auction: 1, name: 1, pinVersion: 1 }).lean();
  if (!team) throw new AppError(404, "INVALID_PIN", "That PIN doesn't match any team. Check with the organizer.");
  const auction = await Auction.findById(team.auction, { name: 1, status: 1 }).lean();
  if (!auction) throw new AppError(404, "INVALID_PIN", "That auction no longer exists.");
  await setCaptainCookie({ aid: auction._id.toString(), tid: team._id.toString(), pv: team.pinVersion });
  return { auctionId: auction._id.toString(), auctionName: auction.name, teamId: team._id.toString(), teamName: team.name };
});
