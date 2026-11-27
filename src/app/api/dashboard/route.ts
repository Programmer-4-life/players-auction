import { route } from "@/server/api";
import { requireUser } from "@/server/session";
import { dashboardStats } from "@/server/services/stats";

export const GET = route(async () => {
  const user = await requireUser();
  return dashboardStats(user.id);
});
