import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { playerImportSchema } from "@/lib/validators/library";
import { importPlayers } from "@/server/services/library";

export const POST = route(async (req) => {
  const user = await requireUser();
  const { players } = await parseBody(req, playerImportSchema);
  return importPlayers(user.id, players);
});
