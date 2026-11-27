import { route } from "@/server/api";
import { requireUser } from "@/server/session";
import { getOwnedAuction } from "@/server/services/auctions";
import { listLogs } from "@/server/services/log";

export const GET = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  const a = await getOwnedAuction(user.id, (await params).id);
  const limit = Number(req.nextUrl.searchParams.get("limit") ?? 500) || 500;
  return { items: await listLogs(a._id.toString(), limit) };
});
