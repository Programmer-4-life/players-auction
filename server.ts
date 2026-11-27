/**
 * Custom server: Next.js + Socket.IO on one port.
 *   npm run dev     (development, hot reload)
 *   npm run build && npm start   (production)
 */
import { createServer } from "node:http";
import { loadEnvConfig } from "@next/env";
import next from "next";
import { Server } from "socket.io";
import { auctionRoom, setIO } from "./src/server/realtime/io-global";

const dev = process.env.NODE_ENV !== "production";
loadEnvConfig(process.cwd(), dev);

const port = Number(process.env.PORT ?? 3000);
// Don't use HOSTNAME: Linux hosts (Render, Docker) set it to the container name, which breaks binding.
const hostname = process.env.BIND_HOST ?? "0.0.0.0";

async function main() {
  const app = next({ dev, hostname, port });
  const handle = app.getRequestHandler();
  await app.prepare();

  const httpServer = createServer((req, res) => handle(req, res));

  const io = new Server(httpServer, {
    path: "/socket.io",
    serveClient: false,
    pingInterval: 10_000,
    pingTimeout: 8_000,
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000 },
  });

  io.on("connection", (socket) => {
    socket.on("join", (auctionId: unknown) => {
      if (typeof auctionId !== "string" || !/^[a-f0-9]{24}$/i.test(auctionId)) return;
      // Clients only ever receive public snapshots, so joining a room needs no auth.
      for (const room of socket.rooms) if (room.startsWith("auction:")) socket.leave(room);
      socket.join(auctionRoom(auctionId));
      socket.emit("joined", auctionId);
    });
    socket.on("leave", (auctionId: unknown) => {
      if (typeof auctionId === "string") socket.leave(auctionRoom(auctionId));
    });
  });

  setIO(io);

  httpServer.listen(port, hostname, () => {
    console.log(`> Cricket Auction ready on http://localhost:${port} (${dev ? "development" : "production"}, socket.io enabled)`);
  });

  const shutdown = () => {
    io.close();
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5_000).unref();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
