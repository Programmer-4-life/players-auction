import { z } from "zod";
import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { auctionTeamSchema } from "@/lib/validators/auction";
import { createAuctionTeam } from "@/server/services/auctions";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  const body = await parseBody(req, auctionTeamSchema.extend({ saveToLibrary: z.boolean().optional().default(false) }));
  const { saveToLibrary, ...data } = body;
  const id = await createAuctionTeam(user.id, (await params).id, data, saveToLibrary);
  return { id };
});
