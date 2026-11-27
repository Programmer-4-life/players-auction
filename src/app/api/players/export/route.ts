import { route } from "@/server/api";
import { requireUser } from "@/server/session";
import { exportPlayers } from "@/server/services/library";

export const GET = route(async () => {
  const user = await requireUser();
  return { rows: await exportPlayers(user.id) };
});
