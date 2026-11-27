import { z } from "zod";
import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { auctionPlayerSchema } from "@/lib/validators/auction";
import { createAuctionPlayer, listAuctionPlayers } from "@/server/services/auctions";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  return { items: await listAuctionPlayers(user.id, (await params).id) };
});

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  const body = await parseBody(req, auctionPlayerSchema.extend({ saveToLibrary: z.boolean().optional().default(false) }));
  const { saveToLibrary, ...data } = body;
  return createAuctionPlayer(user.id, (await params).id, data, saveToLibrary);
});
