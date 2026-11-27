import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { auctionPlayerSchema } from "@/lib/validators/auction";
import { removeAuctionPlayer, updateAuctionPlayer } from "@/server/services/auctions";

type P = { id: string; playerId: string };

export const PUT = route<P>(async (req, { params }) => {
  const user = await requireUser();
  const { id, playerId } = await params;
  return updateAuctionPlayer(user.id, id, playerId, await parseBody(req, auctionPlayerSchema));
});

export const DELETE = route<P>(async (_req, { params }) => {
  const user = await requireUser();
  const { id, playerId } = await params;
  await removeAuctionPlayer(user.id, id, playerId);
  return { ok: true };
});
