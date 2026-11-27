"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, ApiError, errorMessage } from "@/lib/api-client";
import type { LiveSnapshot } from "@/lib/auction/snapshot";
import { useLiveStore } from "@/stores/live-store";

const PROVIDER = process.env.NEXT_PUBLIC_REALTIME_PROVIDER === "ably" ? "ably" : "socketio";
const SAFETY_POLL_MS = 15_000;
const OFFLINE_POLL_MS = 2_500;

/**
 * Subscribes to an auction's live state.
 * - Initial + resync snapshot over HTTP (also after every reconnect).
 * - Push updates via Socket.IO or Ably.
 * - Falls back to polling while disconnected; a slow safety poll catches missed messages.
 * - When the synced countdown reaches zero, nudges the server to finalize (idempotent).
 */
export function useLiveAuction(auctionId: string | null) {
  const { snapshot, connection, clockOffset, reset, apply, setConnection } = useLiveStore();
  const [error, setError] = useState<string | null>(null);
  const connectedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!auctionId) return;
    try {
      const s = await api<LiveSnapshot>(`/api/live/${auctionId}/state`);
      apply(s);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [auctionId, apply]);

  // Connection lifecycle
  useEffect(() => {
    if (!auctionId) return;
    reset(auctionId);
    connectedRef.current = false;
    let disposed = false;
    let cleanup: () => void = () => {};
    void refresh();

    const onUp = () => {
      connectedRef.current = true;
      setConnection("online");
      void refresh(); // resync after (re)connect
    };
    const onDown = () => {
      connectedRef.current = false;
      if (!disposed) setConnection("reconnecting");
    };

    (async () => {
      if (PROVIDER === "ably") {
        const Ably = await import("ably");
        if (disposed) return;
        const client = new Ably.Realtime({ authUrl: "/api/realtime/ably-token", authParams: { auctionId }, autoConnect: true });
        const channel = client.channels.get(`auction:${auctionId}`);
        void channel.subscribe("state", (msg) => apply(msg.data as LiveSnapshot));
        client.connection.on("connected", onUp);
        client.connection.on("disconnected", onDown);
        client.connection.on("suspended", () => setConnection("offline"));
        cleanup = () => {
          channel.unsubscribe();
          client.close();
        };
      } else {
        const { io } = await import("socket.io-client");
        if (disposed) return;
        const socket = io({ path: "/socket.io", transports: ["websocket", "polling"], reconnectionDelayMax: 4000 });
        socket.on("connect", () => {
          socket.emit("join", auctionId);
        });
        socket.on("joined", onUp);
        socket.on("state", (s: LiveSnapshot) => apply(s));
        socket.on("disconnect", onDown);
        socket.io.on("reconnect_failed", () => setConnection("offline"));
        cleanup = () => {
          socket.emit("leave", auctionId);
          socket.disconnect();
        };
      }
    })().catch(() => setConnection("offline"));

    return () => {
      disposed = true;
      cleanup();
    };
  }, [auctionId, apply, refresh, reset, setConnection]);

  // Polling fallback + safety poll
  useEffect(() => {
    if (!auctionId) return;
    const t = setInterval(() => {
      const last = useLiveStore.getState().lastUpdate;
      const gap = connectedRef.current ? SAFETY_POLL_MS : OFFLINE_POLL_MS;
      if (Date.now() - last >= gap) void refresh();
    }, 1000);
    return () => clearInterval(t);
  }, [auctionId, refresh]);

  // Client-side hammer: when our synced countdown hits zero, ask the server to finalize.
  const deadline = snapshot?.status === "live" && snapshot.live.phase === "bidding" ? snapshot.live.deadline : null;
  useEffect(() => {
    if (!auctionId || !deadline) return;
    const jitter = 250 + Math.random() * 600;
    const wait = Math.max(0, deadline - (Date.now() + clockOffset)) + jitter;
    const t = setTimeout(async () => {
      try {
        await api(`/api/live/${auctionId}/tick`, { method: "POST" });
      } catch {
        /* another client or the server timer already did it */
      }
      if (!connectedRef.current) void refresh();
    }, wait);
    return () => clearTimeout(t);
    // clockOffset intentionally omitted: re-scheduling on tiny offset changes is pointless
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auctionId, deadline, refresh]);

  return { snapshot, connection, clockOffset, error, refresh };
}

/** Milliseconds left on the lot clock, ticking ~10×/s, synced with server time. */
export function useCountdown(snapshot: LiveSnapshot | null, clockOffset: number) {
  const [now, setNow] = useState(() => Date.now());
  const running = snapshot?.live.phase === "bidding" && snapshot.status === "live" && snapshot.live.deadline !== null;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [running]);
  if (!snapshot || snapshot.live.phase !== "bidding") return null;
  if (snapshot.status === "paused") return snapshot.live.pausedRemainingMs ?? 0;
  if (!snapshot.live.deadline) return null;
  return Math.max(0, snapshot.live.deadline - (now + clockOffset));
}

/** Place a bid with the version we last saw; stale/conflict responses refresh state. */
export function useBidAction(auctionId: string, refresh: () => Promise<void>) {
  const [pending, setPending] = useState(false);
  const bid = useCallback(
    async (amount: number, teamId?: string) => {
      const s = useLiveStore.getState().snapshot;
      if (!s) return false;
      setPending(true);
      try {
        await api(`/api/live/${auctionId}/bid`, { body: { amount, expectedVersion: s.live.version, teamId } });
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.code === "STALE") {
          toast.warning("Someone bid first — prices refreshed. Try again.");
        } else {
          toast.error(errorMessage(err));
        }
        await refresh();
        return false;
      } finally {
        setPending(false);
      }
    },
    [auctionId, refresh],
  );
  return { bid, pending };
}
