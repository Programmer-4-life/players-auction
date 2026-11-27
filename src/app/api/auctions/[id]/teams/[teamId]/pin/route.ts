import { route } from "@/server/api";
import { requireUser } from "@/server/session";
import { regeneratePin } from "@/server/services/auctions";

export const POST = route<{ id: string; teamId: string }>(async (_req, { params }) => {
  const user = await requireUser();
  const { id, teamId } = await params;
  return regeneratePin(user.id, id, teamId);
});
