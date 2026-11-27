import { route } from "@/server/api";
import { requireUser } from "@/server/session";
import { auctionSummary } from "@/server/services/stats";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  return auctionSummary(user.id, (await params).id);
});
