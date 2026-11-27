import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { controlSchema } from "@/lib/validators/auction";
import { getOwnedAuction } from "@/server/services/auctions";
import { control } from "@/server/services/live";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  await getOwnedAuction(user.id, id);
  const { action, expectedVersion } = await parseBody(req, controlSchema);
  return control(id, action, expectedVersion, user.email || "organizer");
});
