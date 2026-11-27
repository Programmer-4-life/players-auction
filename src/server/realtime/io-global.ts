import type { Server as IOServer } from "socket.io";

/**
 * Dependency-free holder for the Socket.IO server. server.ts (run by tsx) and the
 * route handlers (bundled by Next) are different module graphs in the same process,
 * so the handle lives on globalThis.
 */
const g = globalThis as unknown as { __io?: IOServer };

export function setIO(io: IOServer) {
  g.__io = io;
}

export function getIO(): IOServer | undefined {
  return g.__io;
}

export const auctionRoom = (auctionId: string) => `auction:${auctionId}`;
