import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { createAuctionSchema } from "@/lib/validators/auction";
import { AUCTION_STATUSES, type AuctionStatus } from "@/lib/auction/types";
import { createAuction, listAuctions } from "@/server/services/auctions";

export const GET = route(async (req) => {
  const user = await requireUser();
  const sp = req.nextUrl.searchParams;
  const status = sp.get("status");
  const archived = sp.get("archived");
  return {
    items: await listAuctions(user.id, {
      status: status && (AUCTION_STATUSES as readonly string[]).includes(status) ? (status as AuctionStatus) : undefined,
      archived: archived === null ? undefined : archived === "true",
    }),
  };
});

export const POST = route(async (req) => {
  const user = await requireUser();
  return createAuction(user.id, await parseBody(req, createAuctionSchema));
});
