import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { duplicateSchema } from "@/lib/validators/auction";
import { duplicateAuction } from "@/server/services/auctions";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  return duplicateAuction(user.id, (await params).id, await parseBody(req, duplicateSchema));
});
