"use client";

import { create } from "zustand";
import type { LiveSnapshot } from "@/lib/auction/snapshot";

export type ConnectionState = "connecting" | "online" | "reconnecting" | "offline";

interface LiveState {
  auctionId: string | null;
  snapshot: LiveSnapshot | null;
  connection: ConnectionState;
  /** serverTime - clientTime (ms), smoothed. */
  clockOffset: number;
  lastUpdate: number;
  reset: (auctionId: string | null) => void;
  apply: (s: LiveSnapshot) => boolean;
  setConnection: (c: ConnectionState) => void;
}

export const useLiveStore = create<LiveState>((set, get) => ({
  auctionId: null,
  snapshot: null,
  connection: "connecting",
  clockOffset: 0,
  lastUpdate: 0,
  reset: (auctionId) => set({ auctionId, snapshot: null, connection: "connecting", lastUpdate: 0 }),
  /** Apply a snapshot unless it is older than the one we hold (prevents out-of-order overwrites). */
  apply: (s) => {
    const { auctionId, snapshot, clockOffset, lastUpdate } = get();
    if (auctionId && s.auctionId !== auctionId) return false;
    if (snapshot && s.live.version < snapshot.live.version) return false;
    const measured = s.serverNow - Date.now();
    const offset = lastUpdate === 0 ? measured : clockOffset * 0.7 + measured * 0.3;
    set({ snapshot: s, clockOffset: offset, lastUpdate: Date.now() });
    return true;
  },
  setConnection: (connection) => set({ connection }),
}));
