import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { playerSchema } from "@/lib/validators/library";
import { deletePlayers, getPlayer, updatePlayer } from "@/server/services/library";
import { notFound } from "@/server/errors";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  return getPlayer(user.id, (await params).id);
});

export const PUT = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  return updatePlayer(user.id, (await params).id, await parseBody(req, playerSchema));
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  const res = await deletePlayers(user.id, [(await params).id]);
  if (!res.deleted) throw notFound("Player");
  return res;
});
