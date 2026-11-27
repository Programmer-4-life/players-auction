import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { moveSchema } from "@/lib/validators/auction";
import { movePlayer } from "@/server/services/squads";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  return movePlayer(user.id, (await params).id, await parseBody(req, moveSchema));
});
