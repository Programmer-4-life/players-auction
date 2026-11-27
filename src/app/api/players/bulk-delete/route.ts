import { z } from "zod";
import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { objectId } from "@/lib/validators/common";
import { deletePlayers } from "@/server/services/library";

export const POST = route(async (req) => {
  const user = await requireUser();
  const { ids } = await parseBody(req, z.object({ ids: z.array(objectId).min(1).max(2000) }));
  return deletePlayers(user.id, ids);
});
