import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { presentSchema } from "@/lib/validators/auction";
import { getOwnedAuction } from "@/server/services/auctions";
import { presentPlayer } from "@/server/services/live";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  await getOwnedAuction(user.id, id);
  return presentPlayer(id, await parseBody(req, presentSchema), user.email || "organizer");
});
