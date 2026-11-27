import { NextResponse } from "next/server";
import { clientIp, route } from "@/server/api";
import { tooManyRequests } from "@/server/errors";
import { PUBLIC_LIMIT, rateLimit } from "@/server/rate-limit";
import { finalizeIfExpired } from "@/server/services/live";
import { buildSnapshot } from "@/server/services/snapshot";

/** Public live snapshot (no secrets). Lazily finalizes an expired lot so state is always correct. */
export const GET = route<{ id: string }>(async (req, { params }) => {
  if (!rateLimit(`state:${clientIp(req)}`, PUBLIC_LIMIT)) throw tooManyRequests();
  const { id } = await params;
  await finalizeIfExpired(id);
  const snapshot = await buildSnapshot(id);
  return NextResponse.json(snapshot, { headers: { "Cache-Control": "no-store" } });
});
