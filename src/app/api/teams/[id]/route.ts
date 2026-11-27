import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { teamSchema } from "@/lib/validators/library";
import { deleteTeam, updateTeam } from "@/server/services/library";

export const PUT = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  return updateTeam(user.id, (await params).id, await parseBody(req, teamSchema));
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  await deleteTeam(user.id, (await params).id);
  return { ok: true };
});
