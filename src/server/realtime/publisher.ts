import type { LiveSnapshot } from "@/lib/auction/snapshot";
import { buildSnapshot } from "../services/snapshot";
import { auctionRoom, getIO } from "./io-global";

export const auctionChannel = auctionRoom;
export const STATE_EVENT = "state";

export type RealtimeProvider = "socketio" | "ably";
export const realtimeProvider = (): RealtimeProvider =>
  process.env.NEXT_PUBLIC_REALTIME_PROVIDER === "ably" ? "ably" : "socketio";

const g = globalThis as unknown as {
  __auctionTimers?: Map<string, NodeJS.Timeout>;
  __ablyRest?: import("ably").Rest;
};
const timers = (g.__auctionTimers ??= new Map());

async function sendSocketIO(auctionId: string, snapshot: LiveSnapshot) {
  const io = getIO();
  if (!io) {
    if (process.env.NODE_ENV !== "test") console.warn("[realtime] Socket.IO server not attached — run via `npm run dev` (server.ts).");
    return;
  }
  io.to(auctionChannel(auctionId)).emit(STATE_EVENT, snapshot);
}

async function sendAbly(auctionId: string, snapshot: LiveSnapshot) {
  const key = process.env.ABLY_API_KEY;
  if (!key) {
    console.warn("[realtime] ABLY_API_KEY missing");
    return;
  }
  if (!g.__ablyRest) {
    const Ably = await import("ably");
    g.__ablyRest = new Ably.Rest({ key });
  }
  await g.__ablyRest.channels.get(auctionChannel(auctionId)).publish(STATE_EVENT, snapshot);
}

/**
 * In-process "hammer" timer: finalizes the lot right at the deadline.
 * On serverless hosts this may not survive; connected clients and state reads also
 * trigger the idempotent finalize, so correctness never depends on this timer.
 */
function scheduleExpiry(snapshot: LiveSnapshot) {
  const id = snapshot.auctionId;
  const existing = timers.get(id);
  if (existing) clearTimeout(existing);
  timers.delete(id);
  const { phase, deadline } = snapshot.live;
  if (process.env.NODE_ENV === "test") return; // tests drive expiry explicitly
  if (snapshot.status !== "live" || phase !== "bidding" || !deadline) return;
  const delay = Math.max(0, deadline - Date.now()) + 150;
  const handle = setTimeout(async () => {
    timers.delete(id);
    try {
      const { finalizeIfExpired } = await import("../services/live");
      await finalizeIfExpired(id);
    } catch (err) {
      console.error("[realtime] expiry finalize failed", err);
    }
  }, delay);
  handle.unref?.();
  timers.set(id, handle);
}

/** Build and broadcast the latest snapshot. Never throws — realtime must not fail a committed write. */
export async function publishAuctionState(auctionId: string): Promise<LiveSnapshot | null> {
  try {
    const snapshot = await buildSnapshot(auctionId);
    if (realtimeProvider() === "ably") await sendAbly(auctionId, snapshot);
    else await sendSocketIO(auctionId, snapshot);
    scheduleExpiry(snapshot);
    return snapshot;
  } catch (err) {
    console.error("[realtime] publish failed", err);
    return null;
  }
}
