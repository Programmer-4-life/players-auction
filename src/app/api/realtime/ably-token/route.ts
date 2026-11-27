import { NextResponse } from "next/server";
import { clientIp, route } from "@/server/api";
import { AppError, badRequest, tooManyRequests } from "@/server/errors";
import { PUBLIC_LIMIT, rateLimit } from "@/server/rate-limit";
import { auctionChannel } from "@/server/realtime/publisher";

/** Issues subscribe-only Ably tokens scoped to a single auction channel. */
export const GET = route(async (req) => {
  if (!rateLimit(`ably:${clientIp(req)}`, PUBLIC_LIMIT)) throw tooManyRequests();
  const key = process.env.ABLY_API_KEY;
  if (!key) throw new AppError(503, "REALTIME_DISABLED", "Ably is not configured.");
  const auctionId = req.nextUrl.searchParams.get("auctionId") ?? "";
  if (!/^[a-f0-9]{24}$/i.test(auctionId)) throw badRequest("auctionId required");
  const Ably = await import("ably");
  const rest = new Ably.Rest({ key });
  const tokenRequest = await rest.auth.createTokenRequest({
    capability: JSON.stringify({ [auctionChannel(auctionId)]: ["subscribe"] }),
    ttl: 2 * 60 * 60 * 1000,
  });
  return NextResponse.json(tokenRequest);
});
