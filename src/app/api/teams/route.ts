import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { teamSchema } from "@/lib/validators/library";
import { createTeam, listTeams } from "@/server/services/library";

export const GET = route(async () => {
  const user = await requireUser();
  return { items: await listTeams(user.id) };
});

export const POST = route(async (req) => {
  const user = await requireUser();
  return createTeam(user.id, await parseBody(req, teamSchema));
});
