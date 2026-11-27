import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { auctionTeamSchema } from "@/lib/validators/auction";
import { removeAuctionTeam, updateAuctionTeam } from "@/server/services/auctions";

type P = { id: string; teamId: string };

export const PUT = route<P>(async (req, { params }) => {
  const user = await requireUser();
  const { id, teamId } = await params;
  await updateAuctionTeam(user.id, id, teamId, await parseBody(req, auctionTeamSchema));
  return { ok: true };
});

export const DELETE = route<P>(async (_req, { params }) => {
  const user = await requireUser();
  const { id, teamId } = await params;
  await removeAuctionTeam(user.id, id, teamId);
  return { ok: true };
});
