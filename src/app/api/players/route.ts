import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { playerSchema } from "@/lib/validators/library";
import { createPlayer, listPlayers, type PlayerQuery } from "@/server/services/library";

export const GET = route(async (req) => {
  const user = await requireUser();
  const sp = req.nextUrl.searchParams;
  const query: PlayerQuery = {
    q: sp.get("q") ?? undefined,
    role: sp.get("role") ?? undefined,
    category: sp.get("category") ?? undefined,
    bowlingStyle: sp.get("bowlingStyle") ?? undefined,
    sort: (sp.get("sort") as PlayerQuery["sort"]) ?? undefined,
    page: Number(sp.get("page") ?? 1) || 1,
    pageSize: Number(sp.get("pageSize") ?? 50) || 50,
  };
  return listPlayers(user.id, query);
});

export const POST = route(async (req) => {
  const user = await requireUser();
  return createPlayer(user.id, await parseBody(req, playerSchema));
});
