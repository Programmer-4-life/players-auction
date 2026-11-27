import { clientIp, route } from "@/server/api";
import { tooManyRequests } from "@/server/errors";
import { PUBLIC_LIMIT, rateLimit } from "@/server/rate-limit";
import { finalizeIfExpired } from "@/server/services/live";

/**
 * Called by any connected screen when its synced countdown reaches zero.
 * Safe to expose publicly: the server only finalizes if its own deadline has passed,
 * and the compare-and-set guarantees a single winner.
 */
export const POST = route<{ id: string }>(async (req, { params }) => {
  if (!rateLimit(`tick:${clientIp(req)}`, PUBLIC_LIMIT)) throw tooManyRequests();
  const { id } = await params;
  return finalizeIfExpired(id);
});
