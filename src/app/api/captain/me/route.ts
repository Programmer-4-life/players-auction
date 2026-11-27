import { route } from "@/server/api";
import { unauthorized } from "@/server/errors";
import { getCaptainSession } from "@/server/captain-session";

export const GET = route(async () => {
  const s = await getCaptainSession();
  if (!s) throw unauthorized("Join with your captain PIN.");
  return { auctionId: s.aid, teamId: s.tid, teamName: s.teamName };
});
